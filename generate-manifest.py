#!/usr/bin/env python3
# ABOUTME: Generates file-manifest.json for media file lookup
# ABOUTME: Run this after extracting your ChatGPT export

import os
import json
import glob
import re

def main():
    manifest = {
        'images': {},
        'audio': {}
    }

    # Scan for images
    for pattern in ['*.jpg', '*.jpeg', '*.png']:
        for f in glob.glob(pattern):
            if 'file_' in f:
                match = re.search(r'file_[a-f0-9]+', f)
                if match:
                    file_id = match.group()
                    if file_id not in manifest['images']:
                        manifest['images'][file_id] = []
                    manifest['images'][file_id].append(f)

    # Scan for audio in conversation subdirectories
    for conv_dir in os.listdir('.'):
        audio_dir = os.path.join(conv_dir, 'audio')
        if os.path.isdir(audio_dir):
            for wav in glob.glob(os.path.join(audio_dir, '*.wav')):
                match = re.search(r'file_[a-f0-9]+', wav)
                if match:
                    file_id = match.group()
                    manifest['audio'][file_id] = wav

    # Write manifest
    with open('file-manifest.json', 'w') as f:
        json.dump(manifest, f, indent=2)

    print(f'Created file-manifest.json:')
    print(f'  - {len(manifest["images"])} image files')
    print(f'  - {len(manifest["audio"])} audio files')

if __name__ == '__main__':
    main()
