import { chromium, Browser, Page, BrowserContext } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import ora from 'ora';
import chalk from 'chalk';
import { AIAgent } from './agent';
import { Task, UIState, AgentAction } from './types';
import { config } from './config';

export class UIStateCaptureAgent {
  private browser?: Browser;
  private context?: BrowserContext;
  private page?: Page;
  private agent: AIAgent;
  private outputDir: string;
  private authStatePath: string;

  constructor() {
    this.agent = new AIAgent();
    this.outputDir = path.join(process.cwd(), 'captures');
    this.authStatePath = path.join(process.cwd(), 'linear-auth-state.json');
  }

  async initialize(): Promise<void> {
    const spinner = ora('Launching browser...').start();
    
    this.browser = await chromium.launch({
      headless: false,
      slowMo: 100,
    });

    const hasSavedAuth = fs.existsSync(this.authStatePath);
    
    const contextOptions: any = {
      viewport: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
    };

    if (hasSavedAuth) {
      spinner.text = 'Loading saved authentication...';
      contextOptions.storageState = this.authStatePath;
    }

    this.context = await this.browser.newContext(contextOptions);
    this.page = await this.context.newPage();
    spinner.succeed('Browser launched');

    if (hasSavedAuth) {
      const authSpinner = ora('Using saved authentication session...').start();
      await this.page.goto(config.linearWorkspaceUrl || 'https://linear.app');
      await this.page.waitForTimeout(2000);
      authSpinner.succeed('Authentication loaded from saved session');
    } else if (config.linearApiToken) {
      const authSpinner = ora('Authenticating with Linear API token...').start();
      await this.setupLinearAuth();
      
      await this.context.storageState({ path: this.authStatePath });
      authSpinner.succeed('Authentication complete (session saved for future runs)');
    } else {
      console.log(chalk.yellow('\n⚠️  No saved session or LINEAR_API_TOKEN found'));
      console.log(chalk.white('   Please log into Linear manually in the browser window'));
      console.log(chalk.white('   Your session will be saved for future runs'));
      console.log(chalk.white('   Waiting 15 seconds for you to complete login...\n'));
      
      await this.page.goto(config.linearWorkspaceUrl || 'https://linear.app');
      
      const loginSpinner = ora('Waiting for manual login...').start();
      await new Promise(resolve => setTimeout(resolve, 15000));
      
      await this.context.storageState({ path: this.authStatePath });
      loginSpinner.succeed('Session saved for future runs');
    }
  }

  private async setupLinearAuth(): Promise<void> {
    if (!this.page || !config.linearWorkspaceUrl || !config.linearApiToken) return;

    await this.page.goto(config.linearWorkspaceUrl);
    
    await this.page.evaluate((token) => {
      localStorage.setItem('linear-auth-token', token);
      localStorage.setItem('linear-token', token);
    }, config.linearApiToken);

    await this.page.reload({ waitUntil: 'networkidle' });
    
    await this.page.waitForTimeout(2000);
    
    const isAuthenticated = await this.page.evaluate(() => {
      return !window.location.href.includes('/login') && 
             !document.body.textContent?.includes('Sign in to Linear');
    });

    if (!isAuthenticated) {
      console.log(chalk.yellow('\n⚠️  Automatic authentication may have failed'));
      console.log(chalk.white('   Please verify you are logged in, or log in manually'));
      await this.page.waitForTimeout(5000);
    }
  }

  async executeTask(taskQuery: string, appUrl: string): Promise<Task> {
    if (!this.page) {
      throw new Error('Browser not initialized. Call initialize() first.');
    }

    const task: Task = {
      id: this.generateTaskId(taskQuery),
      query: taskQuery,
      app: new URL(appUrl).hostname,
      states: [],
      startTime: new Date().toISOString(),
      status: 'in-progress',
    };

    console.log(`\nStarting task: "${taskQuery}"\n`);

    const taskDir = path.join(this.outputDir, task.id);
    if (!fs.existsSync(taskDir)) {
      fs.mkdirSync(taskDir, { recursive: true });
    }

    try {
      console.log(chalk.cyan(`\n${'='.repeat(60)}`));
      console.log(chalk.cyan(`  Task: ${taskQuery}`));
      console.log(chalk.cyan('='.repeat(60)));
      
      const navSpinner = ora('Navigating to Linear...').start();
      await this.page.goto(appUrl);
      navSpinner.succeed('Page loaded');
      
      const waitSpinner = ora('Waiting for page to fully load (10 seconds)...').start();
      await this.page.waitForTimeout(10000);
      waitSpinner.succeed('Ready to start');

      await this.captureState(task, taskDir, 'Initial page load', undefined);

      const previousActions: string[] = [];
      let stepNumber = 1;
      let repeatedActions = 0;
      let lastActionType = '';

      while (stepNumber < (config.maxSteps || 30)) {
        console.log(chalk.cyan(`\n${'─'.repeat(60)}`));
        console.log(chalk.bold.white(`STEP ${stepNumber}/${config.maxSteps}`));
        console.log(chalk.cyan('─'.repeat(60)));

        const analyzeSpinner = ora('Analyzing current UI state...').start();
        const screenshot = await this.page.screenshot({ fullPage: false });
        const screenshotBase64 = screenshot.toString('base64');
        analyzeSpinner.text = 'Asking AI what to do next...';
        
        const action = await this.agent.decideNextAction(
          taskQuery,
          screenshotBase64,
          this.page.url(),
          stepNumber,
          previousActions
        );
        
        analyzeSpinner.succeed('AI decided next action');

        console.log(chalk.white(`  Action: ${chalk.bold(action.type.toUpperCase())}`));
        if (action.selector) console.log(chalk.gray(`  Target: ${action.selector}`));
        if (action.value) console.log(chalk.gray(`  Value: "${action.value}"`));
        console.log(chalk.gray(`  Reason: ${action.reasoning}`));

        if (action.type === 'complete') {
          console.log(chalk.green.bold(`\n${'='.repeat(60)}`));
          console.log(chalk.green.bold('  ✓ TASK COMPLETED SUCCESSFULLY'));
          console.log(chalk.green.bold('='.repeat(60)));
          task.status = 'completed';
          break;
        }

        const executeSpinner = ora('Executing action...').start();
        const actionExecuted = await this.executeAction(action);

        if (actionExecuted) {
          executeSpinner.succeed(chalk.green('Action completed successfully'));
          previousActions.push(`${action.type}${action.selector ? `: ${action.selector}` : ''}`);
        } else {
          executeSpinner.warn(chalk.yellow('Action failed or skipped'));
        }

        if (action.type === lastActionType && !actionExecuted) {
          repeatedActions++;
          if (repeatedActions >= 3) {
            console.log(chalk.yellow('\n⚠️  Detected repeated failures - completing task'));
            task.status = 'completed';
            break;
          }
        } else if (actionExecuted) {
          repeatedActions = 0;
        }
        lastActionType = action.type;

        if (action.shouldCapture && action.description) {
          const captureSpinner = ora('Saving screenshot...').start();
          await this.captureState(
            task,
            taskDir,
            action.description,
            `${action.type}${action.selector ? `: ${action.selector}` : ''}`
          );
          captureSpinner.succeed(chalk.blue(`Screenshot saved: "${action.description}"`));
        }

        stepNumber++;

        await this.page.waitForTimeout(500);
      }

      if (task.status !== 'completed') {
        console.log('Warning: Task reached max steps without completion');
      }

      task.endTime = new Date().toISOString();

      await this.saveTaskSummary(task, taskDir);

      return task;
    } catch (error) {
      console.error('Error executing task:', error);
      task.status = 'failed';
      task.endTime = new Date().toISOString();
      throw error;
    }
  }

  private async executeAction(action: AgentAction): Promise<boolean> {
    if (!this.page) return false;

    try {
      switch (action.type) {
        case 'click':
          if (action.selector) {
            try {
              await this.page.click(action.selector, { timeout: 5000 });
              await this.page.waitForTimeout(config.screenshotDelay || 1000);
              return true;
            } catch (e) {
              console.log(`      ERROR: Element not found - ${action.selector}`);
              return false;
            }
          }
          break;

        case 'type':
          if (action.value) {
            try {
              if (action.selector) {
                await this.page.waitForSelector(action.selector, { timeout: 3000, state: 'visible' });
                await this.page.fill(action.selector, action.value);
              } else {
                await this.page.keyboard.type(action.value);
              }
              await this.page.waitForTimeout(300);
              return true;
            } catch (e) {
              try {
                console.log(`      Selector failed, trying direct keyboard input...`);
                await this.page.keyboard.type(action.value);
                await this.page.waitForTimeout(300);
                return true;
              } catch (fallbackError) {
                console.log(`      ERROR: Cannot type - element not found`);
                return false;
              }
            }
          }
          break;

        case 'press':
          if (action.value) {
            try {
              await this.page.keyboard.press(action.value);
              await this.page.waitForTimeout(config.screenshotDelay || 1000);
              return true;
            } catch (e) {
              console.log(`      ERROR: Cannot press key ${action.value}`);
              return false;
            }
          }
          break;

        case 'navigate':
          if (action.value) {
            await this.page.goto(action.value);
            await this.page.waitForTimeout(config.screenshotDelay || 1000);
            return true;
          }
          break;

        case 'wait':
          await this.page.waitForTimeout(2000);
          return true;

        case 'scroll':
          await this.page.evaluate(() => window.scrollBy(0, 300));
          await this.page.waitForTimeout(500);
          return true;

        case 'complete':
        case 'none':
          return false;

        default:
          console.log(`Unknown action: ${action.type}`);
          return false;
      }
    } catch (error) {
      console.log(`Error in ${action.type}`);
      return false;
    }

    return false;
  }

  private async captureState(
    task: Task,
    taskDir: string,
    description: string,
    action?: string
  ): Promise<void> {
    if (!this.page) return;

    const stepNumber = task.states.length + 1;
    const filename = `step-${String(stepNumber).padStart(2, '0')}.png`;
    const screenshotPath = path.join(taskDir, filename);

    await this.page.screenshot({
      path: screenshotPath,
      fullPage: false,
    });

    const state: UIState = {
      stepNumber,
      description,
      screenshotPath: filename,
      timestamp: new Date().toISOString(),
      url: this.page.url(),
      action,
    };

    task.states.push(state);
    console.log(`Captured: ${description}`);
  }

  private async saveTaskSummary(task: Task, taskDir: string): Promise<void> {
    const summary = await this.agent.generateWorkflowSummary(
      task.query,
      task.states.map(s => ({ description: s.description, action: s.action }))
    );

    const metadata = {
      task: {
        id: task.id,
        query: task.query,
        app: task.app,
        status: task.status,
        startTime: task.startTime,
        endTime: task.endTime,
        summary,
      },
      states: task.states.map(s => ({
        step: s.stepNumber,
        description: s.description,
        screenshot: s.screenshotPath,
        url: s.url,
        action: s.action,
        timestamp: s.timestamp,
      })),
    };

    const metadataPath = path.join(taskDir, 'metadata.json');
    fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));

    console.log(`\nTask summary saved to ${metadataPath}`);
  }

  private generateTaskId(query: string): string {
    const timestamp = Date.now();
    const slug = query
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 50);
    return `${slug}-${timestamp}`;
  }

  async cleanup(): Promise<void> {
    console.log('\nCleaning up...');
    
    if (this.page) await this.page.close();
    if (this.context) await this.context.close();
    if (this.browser) await this.browser.close();
  }
}
