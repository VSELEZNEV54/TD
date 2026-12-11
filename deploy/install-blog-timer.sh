#!/bin/sh
set -eu

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then
    echo 'Использование: sudo sh deploy/install-blog-timer.sh ПУБЛИЧНЫЙ_КАТАЛОГ [ПОЛЬЗОВАТЕЛЬ]' >&2
    exit 2
fi
if [ "$(id -u)" != 0 ]; then
    echo 'Для установки системного таймера нужны права администратора.' >&2
    exit 1
fi
command -v systemctl >/dev/null
account=${2:-teacherdesk}
case "$account" in
    *[!a-zA-Z0-9_.-]*|'') echo 'Некорректное имя пользователя службы.' >&2; exit 2 ;;
esac
id "$account" >/dev/null
deploy_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
site=$(CDPATH= cd -- "$1" && pwd -P)

stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
/usr/bin/python3 - "$deploy_dir" "$site" "$stage/config" <<'PY'
import json
from pathlib import Path
import sys
deploy, site, config = map(Path, sys.argv[1:])
src = deploy.parent
if site == src or src in site.parents or site in src.parents:
    sys.exit('Распакуйте материалы отдельно от публичного каталога.')
if not (site / 'blog/index.html').is_file() or not (site / 'sitemap.xml').is_file() or (site / '_pages/index.html').exists():
    sys.exit('Укажите публичный корень TeacherDesk с готовым блогом, а не каталог предпросмотра.')
config.write_text('TEACHERDESK_BLOG_PUBLISHER=' + json.dumps(str(deploy / 'blog_publish.py'), ensure_ascii=False)
                  + '\nTEACHERDESK_PUBLIC_DIR=' + json.dumps(str(site), ensure_ascii=False) + '\n')
PY
sed "s/^User=teacherdesk$/User=$account/" "$deploy_dir/teacherdesk-blog.service" > "$stage/service"
install -m 0644 "$stage/config" /etc/teacherdesk-blog.conf
install -m 0644 "$stage/service" /etc/systemd/system/teacherdesk-blog.service
install -m 0644 "$deploy_dir/teacherdesk-blog.timer" /etc/systemd/system/teacherdesk-blog.timer
systemctl daemon-reload
systemctl start teacherdesk-blog.service
systemctl enable --now teacherdesk-blog.timer
systemctl list-timers --all teacherdesk-blog.timer
