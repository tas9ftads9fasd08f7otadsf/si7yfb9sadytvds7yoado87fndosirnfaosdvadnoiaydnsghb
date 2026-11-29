"""The map editor's checks for tools/ready/: lint, format, types, unit tests, PHP, build."""

from core import Check

CODE = ("*.ts", "*.tsx", "*.js", "*.mjs", "*.json", "*.css", "src/*", "e2e/*", "scripts/*", "public/*")
PHP = ("server/*",)
NODE = ["sh", "-c", "[ -d node_modules ] || npm ci --silent"]

CHECKS = [
    Check("dependencies", NODE, covers=CODE, needs="npm"),
    Check("lint", ["npm", "run", "--silent", "lint"], covers=CODE, needs="npm"),
    Check(
        "format",
        ["npx", "prettier", "--check"],
        covers=("*.ts", "*.tsx", "*.js", "*.mjs", "*.css"),
        needs="npm",
        on_paths=True,
    ),
    Check("types", ["npm", "run", "--silent", "typecheck"], covers=CODE, needs="npm"),
    Check(
        "build",
        ["npm", "run", "--silent", "build"],
        covers=CODE,
        needs="npm",
        waits=True,
        limit=30 * 60,
        part="build",
    ),
    Check("unit tests", ["npm", "test", "--silent"], covers=CODE, needs="npm", waits=True, part="unit"),
    Check(
        "PHP tests",
        ["sh", "-c", "[ -d server/vendor ] || composer install -q --working-dir=server; npm run --silent test:php"],
        covers=PHP,
        needs="php",
        waits=True,
        part="unit",
    ),
]
