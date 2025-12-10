# ChatGPT History Viewer

A local web app for browsing your ChatGPT conversation history export with an elegant, editorial-style interface.

![Screenshot](screenshot.png)

## Features

- **Project Navigation**: Filter conversations by ChatGPT Projects
- **Search**: Full-text search across conversation titles and content (press `/` to focus)
- **Filters**: View All, Starred, or Archived conversations
- **Media Support**: Inline display of images, audio/voice messages, and document attachments
- **Beautiful Typography**: Cormorant Garamond + Source Serif 4 font pairing
- **Responsive Design**: Works on desktop and mobile

## Quick Start

### 1. Export Your ChatGPT Data

1. Go to [ChatGPT Settings](https://chat.openai.com/) → Data Controls → Export Data
2. Wait for the email with your download link
3. Download and unzip the archive

### 2. Set Up the Viewer

```bash
# Clone this repo (or copy the files)
git clone https://github.com/yourusername/chatgpt-history-viewer.git
cd chatgpt-history-viewer

# Copy your exported data into this directory
cp -r /path/to/your/chatgpt-export/* .

# Start a local server
python3 -m http.server 8000

# Open in browser
open http://localhost:8000
```

### 3. (Optional) Configure Project Names

ChatGPT doesn't export project names, only IDs. To add proper names:

1. Copy the template: `cp project-names.example.json project-names.json`
2. Open a conversation from each project to find its `gizmo_id` in the browser console
3. Edit `project-names.json` to map IDs to names

## File Structure

```
chatgpt-history-viewer/
├── index.html              # Main HTML
├── styles.css              # Styles (editorial aesthetic)
├── app.js                  # Application logic
├── project-names.json      # Custom project name mapping (create from template)
├── project-names.example.json  # Template for project names
├── file-manifest.json      # Auto-generated media file index (see below)
│
│ # From your ChatGPT export:
├── conversations.json      # Your conversation data
├── user.json              # Account info
├── *.jpeg, *.png          # Image attachments
└── {conv-id}/audio/*.wav  # Voice message recordings
```

## Generating the File Manifest

For images and audio to display correctly, generate a manifest:

```bash
python3 generate-manifest.py
```

Or manually create `file-manifest.json`:

```json
{
  "images": {
    "file_abc123": ["file_abc123-sanitized.jpeg"]
  },
  "audio": {
    "file_def456": "conversation-id/audio/file_def456-uuid.wav"
  }
}
```

## Customization

### Project Names

Create `project-names.json`:

```json
{
  "g-p-abc123...": "My Project Name",
  "g-p-def456...": "Another Project"
}
```

### Styling

Edit `styles.css` to customize:
- `--bg-*` variables for colors
- `--font-*` variables for typography
- `--accent` for the highlight color

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `/` | Focus search |
| `Esc` | Clear search / Close lightbox |

## Requirements

- A modern web browser
- Python 3 (for the local server) or any static file server
- Your ChatGPT data export

## Privacy

This is a completely local application. Your data never leaves your machine.

## License

MIT
