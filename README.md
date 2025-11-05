# UI State Capture Agent

## Authentication

The agent now supports **automatic authentication** with three methods:

### 1. **API Token** 
Add your Linear API token to `.env`:
```bash
LINEAR_API_TOKEN=lin_api_xxxxxxxxxxxxx
```
The agent will automatically inject this token and authenticate on every run.

### 2. **Session Persistence**
On first run, the agent saves your browser session to `linear-auth-state.json`. Subsequent runs will reuse this session - **no more logging in every time!**

### 3. **Manual Login**
If neither of the above is configured, the agent pauses for 15 seconds allowing you to log in manually. Your session is then saved for future runs.

**Result:** After the first run, you'll never need to log in again! 

## Setup

### Prerequisites

- Node.js 18+ 
- OpenAI API key
- Linear account with API access

### Installation

1. Clone and navigate to the project:
```bash
cd sflight
```

2. Install dependencies:
```bash
npm install
```

3. Install Playwright browsers:
```bash
npx playwright install chromium
```

4. Setup environment variables:
```bash
cp .env.example .env
```

5. Edit `.env` and add your credentials:
```env
OPENAI_API_KEY=sk-your-openai-key-here
LINEAR_API_TOKEN=lin_api_your-token-here
LINEAR_WORKSPACE_URL=https://linear.app/your-workspace
```

### Getting Linear API Token

1. Go to Linear Settings → API → Personal API keys
2. Create a new API key
3. Copy and paste it into `.env`

## Usage

### Run the agent:

```bash
npm run capture
```

### Choose from example tasks:

1. How do I create a project in Linear?
2. How do I create an issue in Linear?
3. How do I filter issues in Linear?
4. How do I change my Linear settings?
5. Custom task (enter your own)

### Output

Results are saved to `captures/<task-id>/`:
```
captures/
  └── how-do-i-create-a-project-in-linear-1730832000000/
      ├── step-01.png          # Screenshot of initial state
      ├── step-02.png          # Screenshot after clicking "Projects"
      ├── step-03.png          # Screenshot of create modal
      ├── step-04.png          # Screenshot after filling form
      ├── step-05.png          # Screenshot of success state
      └── metadata.json        # Task metadata and workflow summary
```