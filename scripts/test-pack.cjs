// Copyright (c) Microsoft Corporation.
// Licensed under the MIT license.

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.resolve(__dirname, '..');
const { name } = require('../package.json');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'bbs-test-pack-'));

function npm(args, cwd) {
    execFileSync(process.execPath, [process.env.npm_execpath, ...args], { cwd, stdio: 'inherit' });
}

function checkInstall(label, spec, flags = []) {
    const cwd = path.join(temp, label);
    fs.mkdirSync(cwd);
    fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ private: true }));
    npm(['install', '--no-audit', '--no-fund', ...flags, spec], cwd);

    for (const module of ['bbs', 'utils', 'math', 'ciphersuite']) {
        for (const suffix of ['.js', '.d.ts', '.js.map']) {
            const file = `js/src/${module}${suffix}`;
            assert.ok(fs.existsSync(path.join(cwd, 'node_modules', name, file)),
                `${label} install is missing ${file}`);
        }
    }
    execFileSync(process.execPath, ['-e',
        `require('node:assert/strict').equal(typeof require(${JSON.stringify(name)}).BBS, 'function')`,
    ], { cwd, stdio: 'inherit' });
    console.log(`${label}: package files and CommonJS entry point verified`);
}

try {
    npm(['pack', '--pack-destination', temp], root);
    const tarballs = fs.readdirSync(temp).filter(file => file.endsWith('.tgz'));
    assert.equal(tarballs.length, 1, 'Expected one packed tarball');
    checkInstall('tarball', path.join(temp, tarballs[0]), ['--ignore-scripts']);

    if (process.argv.includes('--git')) {
        const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
        checkInstall('git', `git+${pathToFileURL(root).href}#${commit}`);
    }
} finally {
    fs.rmSync(temp, { recursive: true, force: true });
}
