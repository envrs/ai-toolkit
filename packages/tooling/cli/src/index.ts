import { createAgent, type AgentConfig } from '@ai-toolkit/agents';
import { createMemoryManager, type MemoryEntry } from '@ai-toolkit/memory';
import { jsonSchema, tool } from '@ai-toolkit/provider-utils';
import { createToolRegistry } from '@ai-toolkit/tools';

export type CLIOptions = {
  readonly command: string;
  readonly args: readonly string[];
  readonly verbose: boolean;
};

export interface CLI {
  run(options: CLIOptions): Promise<void>;
  help(): Promise<void>;
}

export interface CLIEngine {
  registerCLI(name: string, cli: CLI): void;
  getCLI(name: string): CLI | undefined;
}

export function createCLIEngine(): CLIEngine {
  const clis = new Map<string, CLI>();

  return {
    registerCLI: (name, cli) => clis.set(name, cli),
    getCLI: name => clis.get(name),
  };
}

function createEchoTool() {
  return tool({
    description: 'Echoes back the provided text.',
    inputSchema: jsonSchema<{ text: string }>({
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text'],
      additionalProperties: false,
    }),
    execute: async input => input.text,
  });
}

function createAgentCLI(): CLI {
  const memory = createMemoryManager();
  const tools = createToolRegistry();
  tools.register('echo', createEchoTool());

  const config: AgentConfig = {
    modelId: 'openai/gpt-4o',
    name: 'cli-agent',
    description: 'Agent driven by the AI Toolkit CLI.',
    instructions:
      'You are a helpful CLI agent. Use the echo tool to repeat text when asked.',
    maxSteps: 3,
  };

  const agent = createAgent(config);

  function storeMemory(content: string, type: MemoryEntry['type']): void {
    memory.store({
      id: `cli-${Date.now()}`,
      content,
      type,
      metadata: { source: 'cli' },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
  }

  return {
    async run(options) {
      if (options.verbose) {
        console.log(`[cli] Registered tools: ${tools.size}`);
        console.log(`[cli] Memory entries: ${memory.list().length}`);
      }

      if (options.command === 'echo') {
        const text = options.args.join(' ');
        const echo = tools.get('echo');
        if (echo?.execute) {
          const result = await echo.execute(
            { text },
            {
              toolCallId: `cli-${Date.now()}`,
              messages: [],
              context: undefined,
            },
          );
          console.log(typeof result === 'string' ? result : String(result));
          storeMemory(`echo: ${text}`, 'short-term');
        } else {
          console.log(text);
        }
      } else if (options.command === 'ask') {
        const question = options.args.join(' ');
        const result = await agent.execute(question);
        console.log(result.output);
        storeMemory(`q: ${question}`, 'short-term');
        storeMemory(`a: ${result.output}`, 'long-term');
      } else if (options.command === 'memory') {
        const query = options.args.join(' ');
        const entries = memory.search(query);
        if (entries.length === 0) {
          console.log('No matching memory entries.');
        } else {
          for (const entry of entries) {
            console.log(`[${entry.type}] ${entry.content}`);
          }
        }
      } else {
        console.log(`Unknown command: ${options.command}`);
      }
    },

    async help() {
      console.log('AI Toolkit CLI');
      console.log('');
      console.log('Usage: ai-toolkit-cli <command> [args...]');
      console.log('');
      console.log('Commands:');
      console.log('  echo <text>       Echo text back (uses tools domain)');
      console.log('  ask <question>    Ask the agent (uses agents domain)');
      console.log('  memory <query>    Search memory (uses memory domain)');
      console.log('');
      console.log('Options:');
      console.log('  --verbose         Show domain registration info');
    },
  };
}
