import { defineConfig } from '@vscode/test-cli';

export default defineConfig({
	files: 'out/test/**/*.test.js',
	// 本机 VS Code 1.149 的可执行文件名为 Code，测试工具默认查找 Electron
	useInstallation: {
		fromPath: '/Applications/Visual Studio Code.app/Contents/MacOS/Code',
	},
});
