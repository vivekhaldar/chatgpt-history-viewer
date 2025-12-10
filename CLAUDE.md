# Claude Development Guide

## Project Overview

A static web app for browsing ChatGPT conversation exports locally. Pure HTML/CSS/JS with no build step.

## Architecture

### Files

- `index.html` - Single page app structure, loads styles and scripts
- `styles.css` - All styling, CSS variables for theming
- `app.js` - `ChatGPTArchive` class handles all logic

### Data Flow

1. App loads `file-manifest.json` for media file lookup
2. App loads `project-names.json` for custom project names
3. App loads `conversations.json` (the ChatGPT export)
4. Projects extracted from `gizmo_id` fields with `g-p-` prefix
5. Conversations rendered with markdown parsing and media embedding

### ChatGPT Export Structure

```
conversations.json structure:
[{
  id: "uuid",
  title: "Conversation title",
  create_time: unix_timestamp,
  gizmo_id: "g-p-xxx" | null,  // Project ID if in a project
  mapping: {
    "node-id": {
      id: "node-id",
      parent: "parent-id" | null,
      children: ["child-id", ...],
      message: {
        author: { role: "user" | "assistant" | "system" },
        content: {
          content_type: "text" | "code" | "execution_output",
          parts: [string | object]  // Text or media references
        },
        metadata: {
          attachments: [{name, mime_type, id, size}]
        }
      }
    }
  }
}]
```

### Media References

- Images: `sediment://file_xxx` or `sediment://hash#file_xxx#page`
- Audio: `sediment://file_xxx` in `audio_asset_pointer` field
- Local files: `file_xxx-sanitized.jpeg` or `{conv-id}/audio/file_xxx-uuid.wav`

## Key Functions

### `extractMessages(conv)`
Traverses the message tree from root, collecting messages in order.

### `formatContent(content, metadata, conv)`
Renders message content including markdown, attachments, and media.

### `findLocalFile(assetPointer, type)` / `findLocalAudioFile(pointer, convId)`
Maps `sediment://` URLs to local files using the manifest.

### `deriveProjectName(titles, gizmoId)`
Fallback for deriving project names from conversation titles when no mapping exists.

## Common Tasks

### Adding a new filter
1. Add button in `index.html` `.filters` section
2. Add filter logic in `applyFilters()` method
3. Style in `styles.css` if needed

### Supporting new content types
1. Check for new `content_type` in `formatContent()`
2. Add rendering logic in `renderContentPart()`
3. Add styles in `styles.css`

### Changing the theme
Edit CSS variables in `:root` section of `styles.css`:
- `--bg-*` for backgrounds
- `--paper*` / `--ink*` for text colors
- `--accent*` for highlights

## Testing

No test framework - test manually:
1. `python3 -m http.server 8000`
2. Open http://localhost:8000
3. Test with actual ChatGPT export data

## Gotchas

- `assetPointer` can be a string OR an object - always check type before `.match()`
- Message tree can have branches (regenerated responses) - traverse all children
- Large exports (100MB+) may be slow on first load - data is loaded synchronously
- Audio files have UUIDs in filenames - need manifest for lookup
