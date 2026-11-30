#!/bin/bash
# ماك: دبل كلك لتحديث الصور المصغّرة (يحتاج Node 22)
cd "$(dirname "$0")/.."
node tools/make-thumbnails.js
echo ""
read -n 1 -s -r -p "اضغط أي زر للإغلاق"
