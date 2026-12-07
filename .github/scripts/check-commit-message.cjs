const { readFileSync } = require('node:fs');

// Preserve the rules from ubiquity/action-conventional-commits (b35d0804).
const commitTypes = new Set([
  'feat', 'fix', 'docs', 'style', 'refactor', 'test', 'build', 'perf',
  'ci', 'chore', 'revert', 'merge', 'update', 'wip',
]);
const exceptions = ['Merge ', 'Revert ', 'Update ', 'Initial commit'];

function validMessage(message) {
  if (exceptions.some((prefix) => message.startsWith(prefix))) return true;

  const [subjectBeforeColon] = message.split(':', 1);
  const type = subjectBeforeColon.toLowerCase().replace(/\(\S*?\)/, '').replace(/[^a-z]/g, '');
  return commitTypes.has(type);
}

const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const commit = Array.isArray(event.commits) ? event.commits.at(-1) : undefined;

if (!commit) {
  console.log('No commits to check.');
} else if (validMessage(commit.message)) {
  console.log('The latest pushed commit follows the Conventional Commits rules.');
} else {
  console.error('The latest pushed commit does not follow the Conventional Commits rules.');
  process.exitCode = 1;
}
