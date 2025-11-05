import { UIStateCaptureAgent } from './capture-agent';
import { validateConfig } from './config';

async function runBatchTasks() {
  console.log('╔════════════════════════════════════════════════╗');
  console.log('║      UI State Capture - Batch Mode            ║');
  console.log('╚════════════════════════════════════════════════╝\n');

  validateConfig();

  const tasks = [
    {
      query: 'How do I create a project in Linear?',
      url: 'https://linear.app',
    },
    {
      query: 'How do I create an issue in Linear?',
      url: 'https://linear.app',
    },
    {
      query: 'How do I filter issues in Linear?',
      url: 'https://linear.app',
    },
    {
      query: 'How do I view my Linear notifications?',
      url: 'https://linear.app',
    },
    {
      query: 'How do I change my Linear profile settings?',
      url: 'https://linear.app',
    },
  ];

  console.log(`📋 Will execute ${tasks.length} tasks\n`);

  const agent = new UIStateCaptureAgent();
  await agent.initialize();

  const results = [];

  for (let i = 0; i < tasks.length; i++) {
    const task = tasks[i];
    console.log(`\n${'═'.repeat(60)}`);
    console.log(`Task ${i + 1}/${tasks.length}: ${task.query}`);
    console.log('═'.repeat(60));

    try {
      const result = await agent.executeTask(task.query, task.url);
      results.push({
        success: true,
        task: result,
      });

      console.log(`✅ Task ${i + 1} completed: ${result.states.length} states captured`);
    } catch (error) {
      console.error(`❌ Task ${i + 1} failed:`, error);
      results.push({
        success: false,
        error: String(error),
      });
    }

    if (i < tasks.length - 1) {
      console.log('\n⏳ Waiting 5 seconds before next task...');
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }

  await agent.cleanup();

  console.log('\n\n╔════════════════════════════════════════════════╗');
  console.log('║              Batch Summary                     ║');
  console.log('╚════════════════════════════════════════════════╝\n');

  const successful = results.filter(r => r.success).length;
  const failed = results.filter(r => !r.success).length;

  console.log(`✅ Successful: ${successful}/${tasks.length}`);
  console.log(`❌ Failed: ${failed}/${tasks.length}`);

  results.forEach((result, i) => {
    if (result.success && result.task) {
      console.log(`\n${i + 1}. ${result.task.query}`);
      console.log(`   📁 ${result.task.id}`);
      console.log(`   📸 ${result.task.states.length} states captured`);
    }
  });

  process.exit(failed > 0 ? 1 : 0);
}

runBatchTasks();
