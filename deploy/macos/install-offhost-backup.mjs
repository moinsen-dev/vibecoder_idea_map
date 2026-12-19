#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const LABEL = 'dev.moinsen.idea-map-offhost-backup';
const REMOTE_HOST = 'udi@ubuntu-resolute-latest-amd64-base';
const REMOTE_DIRECTORY = '/home/udi/idea-map/backups';

function xmlEscape(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function command(binary, args, options = {}) {
  try {
    return execFileSync(binary, args, {
      encoding: 'utf8',
      stdio: options.ignoreFailure ? 'ignore' : ['ignore', 'pipe', 'pipe'],
    });
  } catch (error) {
    if (options.ignoreFailure) return '';
    throw error;
  }
}

function writeAtomically(filePath, contents, mode) {
  const partialPath = `${filePath}.${process.pid}.partial`;
  writeFileSync(partialPath, contents, { mode });
  renameSync(partialPath, filePath);
  chmodSync(filePath, mode);
}

const fileVaultStatus = command('/usr/bin/fdesetup', ['status']).trim();
if (fileVaultStatus !== 'FileVault is On.') {
  throw new Error('Refusing to install off-host database storage because FileVault is not on');
}

const userHome = homedir();
const applicationDirectory = join(userHome, 'Library', 'Application Support', 'Idea Map Backup');
const executableDirectory = join(applicationDirectory, 'bin');
const backupDirectory = join(applicationDirectory, 'backups');
const logDirectory = join(applicationDirectory, 'logs');
const launchAgentDirectory = join(userHome, 'Library', 'LaunchAgents');
const launchAgentPath = join(launchAgentDirectory, `${LABEL}.plist`);
for (const directory of [applicationDirectory, executableDirectory, backupDirectory, logDirectory, launchAgentDirectory]) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
}
for (const directory of [applicationDirectory, executableDirectory, backupDirectory, logDirectory]) {
  chmodSync(directory, 0o700);
}

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const sourceScript = join(sourceDirectory, 'pull-offhost-backup.mjs');
if (!existsSync(sourceScript)) throw new Error(`Backup puller is missing: ${sourceScript}`);
const installedScript = join(executableDirectory, 'pull-offhost-backup.mjs');
const scriptTemporaryPath = `${installedScript}.${process.pid}.partial`;
copyFileSync(sourceScript, scriptTemporaryPath);
chmodSync(scriptTemporaryPath, 0o700);
renameSync(scriptTemporaryPath, installedScript);

const nodeBinary = ['/opt/homebrew/bin/node', '/usr/local/bin/node', process.execPath]
  .find((candidate) => candidate.startsWith('/') && existsSync(candidate));
if (!nodeBinary) throw new Error('Node executable must resolve to an installed absolute path');

const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xmlEscape(nodeBinary)}</string>
    <string>--no-warnings</string>
    <string>${xmlEscape(installedScript)}</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>IDEA_MAP_REMOTE_HOST</key>
    <string>${REMOTE_HOST}</string>
    <key>IDEA_MAP_REMOTE_DIR</key>
    <string>${REMOTE_DIRECTORY}</string>
    <key>IDEA_MAP_BACKUP_DIR</key>
    <string>${xmlEscape(backupDirectory)}</string>
    <key>IDEA_MAP_BACKUP_RETENTION_DAYS</key>
    <string>35</string>
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>StartInterval</key>
  <integer>3600</integer>
  <key>ProcessType</key>
  <string>Background</string>
  <key>LowPriorityIO</key>
  <true/>
  <key>StandardOutPath</key>
  <string>${xmlEscape(join(logDirectory, 'backup.log'))}</string>
  <key>StandardErrorPath</key>
  <string>${xmlEscape(join(logDirectory, 'backup.error.log'))}</string>
</dict>
</plist>
`;
writeAtomically(launchAgentPath, plist, 0o600);

command('/usr/bin/plutil', ['-lint', launchAgentPath]);
const serviceTarget = `gui/${userInfo().uid}/${LABEL}`;
command('/bin/launchctl', ['bootout', serviceTarget], { ignoreFailure: true });
command('/bin/launchctl', ['bootstrap', `gui/${userInfo().uid}`, launchAgentPath]);
command('/bin/launchctl', ['kickstart', '-k', serviceTarget]);

const installedDigest = readFileSync(installedScript).length;
process.stdout.write(`${JSON.stringify({
  status: 'installed',
  label: LABEL,
  launchAgentPath,
  backupDirectory,
  installedScript,
  installedBytes: installedDigest,
})}\n`);
