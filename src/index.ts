import { UIStateCaptureAgent } from './capture-agent';
import { validateConfig } from './config';
import * as readline from 'readline';
import chalk from 'chalk';

async function main() {
  console.log(chalk.cyan.bold('\n╔════════════════════════════════════════════════╗'));
  console.log(chalk.cyan.bold('║   UI State Capture Agent - Linear Edition     ║'));
  console.log(chalk.cyan.bold('╚════════════════════════════════════════════════╝\n'));

  try {
    validateConfig();

    const agent = new UIStateCaptureAgent();
    await agent.initialize();

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    console.log(chalk.white('Available example tasks:'));
    console.log('1. How do I create a project in Linear?');
    console.log('2. How do I create an issue in Linear?');
    console.log('3. How do I filter issues in Linear?');
    console.log('4. How do I change my Linear settings?');
    console.log('5. Custom task\n');

    const choice = await new Promise<string>((resolve) => {
      rl.question(chalk.yellow('Select a task (1-5) or press Enter for task 1: '), (answer) => {
        resolve(answer || '1');
      });
    });

    let taskQuery: string;
    let appUrl: string = 'https://linear.app';

    switch (choice) {
      case '1':
        taskQuery = 'How do I create a project in Linear?';
        break;
      case '2':
        taskQuery = 'How do I create an issue in Linear?';
        break;
      case '3':
        taskQuery = 'How do I filter issues in Linear?';
        break;
      case '4':
        taskQuery = 'How do I change my Linear settings?';
        break;
      case '5':
        taskQuery = await new Promise<string>((resolve) => {
          rl.question('Enter your custom task: ', resolve);
        });
        appUrl = await new Promise<string>((resolve) => {
          rl.question('Enter the app URL (or press Enter for Linear): ', (answer) => {
            resolve(answer || 'https://linear.app');
          });
        });
        break;
      default:
        taskQuery = 'How do I create a project in Linear?';
    }

    rl.close();

    const task = await agent.executeTask(taskQuery, appUrl);

    console.log(chalk.green.bold('\n╔════════════════════════════════════════════════╗'));
    console.log(chalk.green.bold('║              Task Completed!                   ║'));
    console.log(chalk.green.bold('╚════════════════════════════════════════════════╝\n'));
    console.log(chalk.white(`📁 Results: ${chalk.cyan(`captures/${task.id}/`)}`));
    console.log(chalk.white(`📊 Screenshots: ${chalk.cyan(task.states.length.toString())}`));
    console.log(chalk.white(`⏱️  Duration: ${chalk.cyan(calculateDuration(task.startTime, task.endTime || new Date().toISOString()))}`));

    await agent.cleanup();
    process.exit(0);
  } catch (error) {
    console.error(chalk.red('\n❌ Fatal error:'), error);
    process.exit(1);
  }
}

function calculateDuration(start: string, end: string): string {
  const duration = new Date(end).getTime() - new Date(start).getTime();
  const seconds = Math.floor(duration / 1000);
  const minutes = Math.floor(seconds / 60);
  
  if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  }
  return `${seconds}s`;
}

main();
