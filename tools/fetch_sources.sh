#!/usr/bin/env bash
# Downloads the digital editions used to EXTRACT and verify religious text (not shipped with the app).
set -e; mkdir -p src
curl -sL -o src/risan_quran-json_v3.1.2_dist_quran.json https://raw.githubusercontent.com/risan/quran-json/v3.1.2/dist/quran.json
curl -sL -o src/bukhari.json https://raw.githubusercontent.com/AhmedBaset/hadith-json/main/db/by_book/the_9_books/bukhari.json
curl -sL -o src/muslim.json  https://raw.githubusercontent.com/AhmedBaset/hadith-json/main/db/by_book/the_9_books/muslim.json
echo "Sources saved to ./src (set SRC path in build_content.py / audit_content.py)"
