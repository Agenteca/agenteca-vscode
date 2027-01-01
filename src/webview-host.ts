import { randomBytes } from 'node:crypto';
import * as vscode from 'vscode';
import type { Boot } from './protocol';
import { editorTools, webviewStrings } from './view-model';

/**
 * HTML shell of a webview. Strict content policy: no remote resource, only the extension's own
 * script (with a nonce) and style sheet. Everything shown comes as data and is written into the
 * page as text by the script, never as HTML.
 */
export function webviewHtml(webview: vscode.Webview, extensionUri: vscode.Uri, mode: Boot['mode']): string {
  const nonce = randomBytes(16).toString('base64');
  const script = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'dist', 'webview.js'));
  const style = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'webview.css'));
  const boot: Boot = { mode, strings: webviewStrings(), suggestedTools: editorTools(vscode.env.appName) };
  const data = JSON.stringify(boot).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${vscode.env.language}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; img-src ${webview.cspSource};">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${style}">
</head>
<body class="mode-${mode}">
<div id="app"></div>
<script nonce="${nonce}" id="boot" type="application/json">${data}</script>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
}

export function webviewOptions(extensionUri: vscode.Uri): vscode.WebviewOptions {
  return {
    enableScripts: true,
    localResourceRoots: [
      vscode.Uri.joinPath(extensionUri, 'dist'),
      vscode.Uri.joinPath(extensionUri, 'media'),
    ],
  };
}
