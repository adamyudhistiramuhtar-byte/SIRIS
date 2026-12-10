#!/usr/bin/env node
/**
 * Helper client to call Atlassian MCP tools via mcp-remote.
 * Uses authenticated session in ~/.mcp-auth/mcp-remote-v1.
 */

import { spawn } from 'node:child_process';

const CLOUD_ID = '4a011f0c-8630-4a56-8321-2138141cc822';

export async function callJiraTool(toolName, args = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn('npx', ['-y', 'mcp-remote', 'https://mcp.atlassian.com/v2/mcp'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let buffer = '';
    let isInitialized = false;

    const timeout = setTimeout(() => {
      child.kill();
      reject(new Error(`Timeout calling tool: ${toolName}`));
    }, 30000);

    child.stdout.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.id === 1 && !isInitialized) {
            isInitialized = true;
            child.stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                method: 'notifications/initialized',
              }) + '\n',
            );

            // Execute the requested tool call
            child.stdin.write(
              JSON.stringify({
                jsonrpc: '2.0',
                id: 2,
                method: 'tools/call',
                params: {
                  name: toolName,
                  arguments: {
                    cloudId: CLOUD_ID,
                    ...args,
                  },
                },
              }) + '\n',
            );
          } else if (msg.id === 2) {
            clearTimeout(timeout);
            child.kill();
            if (msg.error) {
              reject(new Error(JSON.stringify(msg.error)));
            } else {
              const textContent = msg.result?.content?.[0]?.text;
              try {
                resolve(JSON.parse(textContent));
              } catch {
                resolve(textContent || msg.result);
              }
            }
          }
        } catch {
          // ignore non-json log lines
        }
      }
    });

    child.stderr.on('data', () => {
      // ignore debug logs
    });

    child.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    // Send initialize request
    child.stdin.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2024-11-05',
          capabilities: {},
          clientInfo: { name: 'siris-mcp-client', version: '1.0.0' },
        },
      }) + '\n',
    );
  });
}

// CLI execution support: node scripts/jira-mcp-client.mjs <toolName> '<jsonArgs>'
if (process.argv[1].endsWith('jira-mcp-client.mjs') && process.argv[2]) {
  const toolName = process.argv[2];
  const args = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  callJiraTool(toolName, args)
    .then((result) => {
      console.log(JSON.stringify(result, null, 2));
      process.exit(0);
    })
    .catch((err) => {
      console.error('Error:', err.message);
      process.exit(1);
    });
}

