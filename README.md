# MUR Patterns for VS Code

AI-powered pattern learning and injection for your codebase.

## Features

- **Pattern Injection**: Automatically inject relevant learned patterns into your context
- **Pattern Search**: Search your pattern library with natural language
- **Pattern Stats**: View usage analytics and effectiveness scores
- **Learn from Code**: Extract patterns from your current file or selection
- **Feedback**: Rate patterns to improve effectiveness tracking

## Requirements

- [mur-core](https://github.com/mur-run/mur-core) CLI installed
- Patterns configured in `~/.mur/patterns/`

### Install mur-core

```bash
# Homebrew (macOS/Linux)
brew tap mur-run/tap
brew install mur

# Or direct install
go install github.com/mur-run/mur-core/cmd/mur@latest
```

## Commands

| Command | Shortcut | Description |
|---------|----------|-------------|
| `MUR: Inject Patterns` | `Cmd+Shift+M` | Inject relevant patterns |
| `MUR: Search Patterns` | `Cmd+Shift+F M` | Search pattern library |
| `MUR: Show Pattern Stats` | - | View analytics |
| `MUR: Learn from Current File` | - | Extract patterns from file |
| `MUR: Rate Pattern` | - | Give feedback on patterns |

## Extension Settings

| Setting | Default | Description |
|---------|---------|-------------|
| `mur.autoInject` | `false` | Auto-inject patterns on file open |
| `mur.murPath` | `mur` | Path to mur CLI binary |
| `mur.maxPatterns` | `5` | Maximum patterns to inject |

## Usage

### Inject Patterns

1. Open a file in VS Code
2. Press `Cmd+Shift+M` (or `Ctrl+Shift+M` on Windows/Linux)
3. Relevant patterns appear in the Output panel

### Search Patterns

1. Press `Cmd+Shift+F M`
2. Enter your search query (e.g., "Swift testing", "Docker optimization")
3. Results appear in the Output panel

### Learn from Code

1. Select code in the editor (or leave empty for full file)
2. Right-click and select "MUR: Learn from Current File"
3. Extracted patterns are shown in the Output panel

## How It Works

This extension integrates with the mur-core CLI to:

1. **Inject**: Runs `mur inject` with file context to get relevant patterns
2. **Search**: Runs `mur search` with your query
3. **Stats**: Runs `mur stats` to show analytics
4. **Learn**: Runs `mur learn` to extract patterns from code
5. **Feedback**: Runs `mur feedback` to rate patterns

All patterns are stored locally in `~/.mur/patterns/` and can be synced via git or mur.run cloud.

## Links

- [mur-core GitHub](https://github.com/mur-run/mur-core)
- [mur.run Dashboard](https://app.mur.run)
- [Documentation](https://docs.mur.run)

## License

MIT
