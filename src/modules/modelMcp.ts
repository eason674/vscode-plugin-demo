import vscode from "vscode";
import { MultiServerMCPClient } from "@langchain/mcp-adapters";
import type { StructuredToolInterface } from "@langchain/core/tools";

export class ModelMcp {
  private initPromise?: Promise<void>;
  private allTools: StructuredToolInterface[] = [];

  private async initMcp(): Promise<void> {
    const workspacePath = vscode.workspace.workspaceFolders?.[0].uri.fsPath;
    const client = new MultiServerMCPClient({
      filesystem: {
        transport: "stdio",
        command: "npx",
        args: [
          "-y",
          "@modelcontextprotocol/server-filesystem",
          workspacePath || ".",
        ],
      },
      fetch: {
        command: "npx",
        args: ["-y", "@tokenizin/mcp-npx-fetch"],
        restart: { enabled: true, maxAttempts: 3, delayMs: 3000 },
      },
    });
    this.allTools = await client.getTools();
    console.log(`MCP 初始化成功，加载 ${this.allTools.length} 个工具`);
  }

  /** 懒加载：导入模块时不启动 npx，首次建 Agent 时才连接 */
  public async getAllTools(): Promise<StructuredToolInterface[]> {
    if (!this.initPromise) {
      this.initPromise = this.initMcp().catch((error) => {
        console.error("MCP 初始化失败，本次对话将不带 MCP 工具:", error);
        this.allTools = [];
      });
    }
    await this.initPromise;
    return this.allTools;
  }
}

export const mcpClient = new ModelMcp();
