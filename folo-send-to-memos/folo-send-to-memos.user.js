// ==UserScript==
// @name         Folo - 发送到 Memos
// @namespace    Folo
// @version      1.4.0
// @description  在 Folo 图片和文章页添加按钮发送到 Memos，并增强文章复制标题为标题正文一并复制
// @author       vsiu
// @license      GPL-3.0-or-later
// @match        https://app.folo.is/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      *
// @run-at       document-idle
// ==/UserScript==

/*
 * Folo - 发送到 Memos
 * Copyright (C) 2026 vsiu
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * 收录版：保留原作者标识（@author / @name / @namespace），仅调整许可与版权块。
 */

(function () {
    'use strict';

    const PICTURES_RE = /^\/timeline\/pictures\b/;
    const ARTICLES_RE = /^\/timeline\/articles\/[^/]+\/(\d+)\b/;
    const NOTIFICATIONS_RE = /^\/timeline\/notifications\/.+\/(\d+)\b/;
    const MARKER = 'data-memos-injected';
    const ARTICLE_MARKER = 'data-memos-article-injected';
    const COPY_MARKER = 'data-memos-copy-bound';
    const ICON_SEND = '<svg viewBox="0 0 24 24" width="1em" height="1em"><path fill="currentColor" d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" transform="rotate(-45 12 12)"/></svg>';
    const ICON_CHECK = '<svg viewBox="0 0 24 24" width="1em" height="1em"><path fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" d="M5 12l5 5L20 7"/></svg>';
    const BTN_CLASS = 'no-drag-region pointer-events-auto inline-flex items-center justify-center hover:bg-theme-item-hover data-[state=open]:bg-theme-item-active rounded-md duration-200 disabled:cursor-not-allowed disabled:opacity-50 text-base size-[1.3rem]';

    /* ── config ── */

    function injectStyles() {
        if (document.getElementById('folo-mcfg-styles')) return;
        const s = document.createElement('style');
        s.id = 'folo-mcfg-styles';
        s.textContent = `
.fmcfg-overlay{position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.18);opacity:0;transition:opacity .22s ease}
.fmcfg-overlay.show{opacity:1}
.fmcfg-modal{position:fixed;z-index:10001;top:50%;left:50%;width:340px;padding:28px 24px 20px;border-radius:14px;background:rgba(255,255,255,.72);backdrop-filter:blur(60px) saturate(190%);-webkit-backdrop-filter:blur(60px) saturate(190%);box-shadow:0 0 0 .5px rgba(0,0,0,.06),0 4px 24px rgba(0,0,0,.1),0 12px 48px rgba(0,0,0,.06);color:#1d1d1f;font-family:system-ui,-apple-system,BlinkMacSystemFont,sans-serif;transform:translate(-50%,-50%) scale(.6);opacity:0;transition:transform .5s cubic-bezier(.2,.9,.25,1),opacity .28s ease}
.fmcfg-overlay.show .fmcfg-modal{transform:translate(-50%,-50%) scale(1);opacity:1}
.fmcfg-title{margin:0 0 22px;font-size:17px;font-weight:600;text-align:center;letter-spacing:-.01em}
.fmcfg-field+.fmcfg-field{margin-top:14px}
.fmcfg-label{display:block;margin-bottom:5px;font-size:13px;font-weight:500;opacity:.5}
.fmcfg-input{width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid rgba(0,0,0,.08);border-radius:9px;background:rgba(0,0,0,.03);font-size:14px;font-family:inherit;color:inherit;outline:none;transition:border-color .2s,box-shadow .2s}
.fmcfg-input:focus{border-color:#007aff;box-shadow:0 0 0 3.5px rgba(0,122,255,.12)}
.fmcfg-input::placeholder{color:rgba(0,0,0,.25)}
.fmcfg-actions{display:flex;gap:10px;margin-top:24px;justify-content:flex-end}
.fmcfg-actions button{padding:8px 22px;border-radius:9px;border:none;font-size:14px;font-weight:500;cursor:pointer;font-family:inherit;transition:filter .15s}
.fmcfg-actions button:active{filter:brightness(.88)}
.fmcfg-cancel{background:rgba(0,0,0,.05);color:inherit}
.fmcfg-confirm{background:#007aff;color:#fff}
@media(prefers-color-scheme:dark){
.fmcfg-modal{background:rgba(44,44,46,.72);color:#f5f5f7;box-shadow:0 0 0 .5px rgba(255,255,255,.06),0 4px 24px rgba(0,0,0,.3),0 12px 48px rgba(0,0,0,.18)}
.fmcfg-input{border-color:rgba(255,255,255,.1);background:rgba(255,255,255,.06)}
.fmcfg-input:focus{border-color:#0a84ff;box-shadow:0 0 0 3.5px rgba(10,132,255,.18)}
.fmcfg-input::placeholder{color:rgba(255,255,255,.25)}
.fmcfg-cancel{background:rgba(255,255,255,.08)}
.fmcfg-confirm{background:#0a84ff}
}`;
        document.head.appendChild(s);
    }

    async function getConfig() {
        const host = GM_getValue('FOLO_MEMOS_HOST', '');
        const token = GM_getValue('FOLO_MEMOS_TOKEN', '');
        if (host && token) return { host, token };
        return editConfig();
    }

    let _cfgP = null;

    function editConfig() {
        if (_cfgP) return _cfgP;
        injectStyles();
        _cfgP = new Promise((resolve) => {
            const ov = document.createElement('div');
            ov.className = 'fmcfg-overlay';
            const m = document.createElement('div');
            m.className = 'fmcfg-modal';
            m.innerHTML = '<div class="fmcfg-title">Memos 配置</div>'
                + '<div class="fmcfg-field"><label class="fmcfg-label">实例地址</label>'
                + '<input class="fmcfg-input" data-key="host" type="url" placeholder="https://memos.example.com"></div>'
                + '<div class="fmcfg-field"><label class="fmcfg-label">访问令牌</label>'
                + '<input class="fmcfg-input" data-key="token" type="password" placeholder="以 memos_pat_ 开头"></div>'
                + '<div class="fmcfg-actions"><button class="fmcfg-cancel" type="button">取消</button>'
                + '<button class="fmcfg-confirm" type="button">确认</button></div>';
            const hI = m.querySelector('[data-key="host"]');
            const tI = m.querySelector('[data-key="token"]');
            hI.value = GM_getValue('FOLO_MEMOS_HOST', '');
            tI.value = GM_getValue('FOLO_MEMOS_TOKEN', '');
            ov.appendChild(m);
            document.body.appendChild(ov);
            requestAnimationFrame(() => requestAnimationFrame(() => ov.classList.add('show')));
            hI.focus();

            function close(r) {
                ov.classList.remove('show');
                setTimeout(() => ov.remove(), 500);
                _cfgP = null;
                resolve(r);
            }
            m.querySelector('.fmcfg-cancel').onclick = () => close(null);
            ov.addEventListener('click', (e) => { if (e.target === ov) close(null); });
            m.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); });
            m.querySelector('.fmcfg-confirm').onclick = () => {
                const h = hI.value.replace(/\/+$/, '');
                const t = tI.value;
                GM_setValue('FOLO_MEMOS_HOST', h);
                GM_setValue('FOLO_MEMOS_TOKEN', t);
                close(h && t ? { host: h, token: t } : null);
            };
        });
        return _cfgP;
    }

    /* ── published tracking ── */

    function isPublished(entryId) {
        return GM_getValue('FOLO_PUBLISHED', []).includes(String(entryId));
    }

    function markPublished(entryId) {
        const list = GM_getValue('FOLO_PUBLISHED', []);
        list.push(String(entryId));
        GM_setValue('FOLO_PUBLISHED', list);
    }

    function cleanupPublished() {
        const today = new Date().toDateString();
        if (GM_getValue('FOLO_PUBLISHED_DATE', '') !== today) {
            GM_setValue('FOLO_PUBLISHED', []);
            GM_setValue('FOLO_PUBLISHED_DATE', today);
        }
    }

    /* ── api ── */

    // 26.10 起 REST 路由不再带 v1（/api/memos）。CreateMemo 的请求体就是 Memo 消息本身，
    // 创建时 state 被忽略（新建恒为 NORMAL），因此只提交 content 与 visibility。
    const MEMO_PATH = '/api/memos';

    function memosFailureText(status) {
        if (status === 401) return '令牌无效或已过期，请在「设置 → 访问令牌」重新创建';
        if (status === 404 || status === 405 || status === 410) return '未找到 Memos 接口（' + MEMO_PATH + '），请确认实例为 26.10 或更高版本';
        return '发布到 Memos 失败（HTTP ' + status + '）';
    }

    function sendToMemos(content) {
        return getConfig().then(cfg => {
            if (!cfg) throw new Error('未配置');
            return new Promise((resolve, reject) => {
                GM_xmlhttpRequest({
                    method: 'POST',
                    url: `${cfg.host}${MEMO_PATH}`,
                    timeout: 15000,
                    headers: { Authorization: `Bearer ${cfg.token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
                    data: JSON.stringify({ content, visibility: 'PRIVATE' }),
                    onload(r) {
                        if (r.status >= 200 && r.status < 300) {
                            try { resolve(JSON.parse(r.responseText)); } catch { resolve(null); }
                        } else reject(new Error(memosFailureText(r.status)));
                    },
                    ontimeout() { reject(new Error('连接 Memos 超时，请检查实例地址或网络')); },
                    onerror() { reject(new Error('无法连接 Memos，请检查实例地址、HTTPS 或网络')); },
                });
            });
        });
    }

    function fetchEntry(entryId) {
        return fetch(`https://api.folo.is/entries?id=${encodeURIComponent(entryId)}`, {
            credentials: 'include',
        }).then((r) => {
            if (!r.ok) throw new Error(`Folo HTTP ${r.status}`);
            return r.json();
        }).then((data) => {
            const entry = data?.data?.entries;
            if (!entry) throw new Error('未读取到文章内容');
            return entry;
        });
    }

    /* ── extract ── */

    function escMd(s) { return s.replace(/([[\]()\\])/g, '\\$1'); }

    function normalizeText(s) {
        return (s || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
    }

    function nodeToMarkdown(node) {
        if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
        if (node.nodeType !== Node.ELEMENT_NODE) return '';

        const tag = node.tagName.toLowerCase();
        const children = () => [...node.childNodes].map(nodeToMarkdown).join('');
        const block = (text) => {
            const t = normalizeText(text);
            return t ? `${t}\n\n` : '';
        };

        if (tag === 'br') return '\n';
        if (tag === 'strong' || tag === 'b') return `**${normalizeText(children())}**`;
        if (tag === 'em' || tag === 'i') return `*${normalizeText(children())}*`;
        if (tag === 'code') return `\`${normalizeText(children())}\``;
        if (tag === 'a') {
            const text = normalizeText(children()) || node.href;
            return node.href ? `[${escMd(text)}](${node.href})` : text;
        }
        if (/^h[1-6]$/.test(tag)) {
            const level = Number(tag.slice(1));
            return `${'#'.repeat(level)} ${normalizeText(children())}\n\n`;
        }
        if (tag === 'p' || tag === 'div' || tag === 'section' || tag === 'article') {
            return block(children());
        }
        if (tag === 'blockquote') {
            const text = normalizeText(children());
            return text ? `${text.split('\n').map((line) => `> ${line}`).join('\n')}\n\n` : '';
        }
        if (tag === 'ul' || tag === 'ol') {
            const ordered = tag === 'ol';
            return [...node.children].map((li, i) => {
                const text = normalizeText(nodeToMarkdown(li)).replace(/\n+/g, '\n  ');
                return text ? `${ordered ? `${i + 1}.` : '-'} ${text}` : '';
            }).filter(Boolean).join('\n') + '\n\n';
        }
        if (tag === 'li') return children();
        if (tag === 'pre') {
            const code = node.textContent || '';
            return code.trim() ? `\`\`\`\n${code.replace(/\n+$/, '')}\n\`\`\`\n\n` : '';
        }
        if (tag === 'img') {
            const src = node.currentSrc || node.src;
            return src ? `![${escMd(node.alt || '')}](${src})` : '';
        }
        return children();
    }

    function htmlToMarkdown(html) {
        const doc = new DOMParser().parseFromString(`<main>${html || ''}</main>`, 'text/html');
        return normalizeText(nodeToMarkdown(doc.body.firstElementChild)).replace(/\n{3,}/g, '\n\n');
    }

    function getSourceUrl(imgSrc) {
        const m = imgSrc.match(/\/(\d+)_p\d+\.\w+$/);
        if (m && /i\.pximg\.net|i\.pixiv\.re/.test(imgSrc)) return `https://www.pixiv.net/artworks/${m[1]}`;
        return null;
    }

    function getEntryData(container) {
        const entry = container.closest('[data-entry-id]');
        if (!entry) return null;
        const img = entry.querySelector('img[alt="cover"]');
        if (!img?.src) return null;
        const el = entry.querySelector('.rfm-initial-child-container .rfm-child:first-child span.align-middle');
        return { id: entry.dataset.entryId, src: img.src, sourceUrl: getSourceUrl(img.src), title: el?.textContent?.trim() || '' };
    }

    function getNotificationId() {
        return location.pathname.match(NOTIFICATIONS_RE)?.[1] || null;
    }

    function getArticleId() {
        return location.pathname.match(ARTICLES_RE)?.[1] || null;
    }

    function getArticleSourceUrl(entry) {
        return entry?.url || entry?.externalUrl || entry?.sourceUrl
            || document.querySelector('[data-testid="entry-render"] a[href^="http"]')?.href
            || null;
    }

    async function buildMemoFromEntryId(entryId, message) {
        if (!entryId) throw new Error(message);
        const entry = await fetchEntry(entryId);
        const title = normalizeText(entry.title || document.title.replace(/\s+\|\s+Folo$/, ''));
        const sourceUrl = getArticleSourceUrl(entry);
        const body = htmlToMarkdown(entry.content || entry.description || entry.summary || '');
        const titleLine = sourceUrl && title ? `[${escMd(title)}](${sourceUrl})` : (title ? `# ${title}` : sourceUrl);
        return {
            entryId,
            content: [titleLine, body].filter(Boolean).join('\n\n').trim(),
        };
    }

    function buildArticleMemo() {
        return buildMemoFromEntryId(getArticleId(), '当前不是 Folo 文章页');
    }

    function buildNotificationMemo() {
        return buildMemoFromEntryId(getNotificationId(), '当前不是 Folo 通知页');
    }

    /* ── button ── */

    function createBtn(container) {
        const btn = document.createElement('button');
        btn.className = BTN_CLASS;
        btn.type = 'button';
        btn.setAttribute('aria-label', '发送到 Memos');
        btn.innerHTML = ICON_SEND;

        let timer = null, held = false;
        btn.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            held = false;
            timer = setTimeout(() => { held = true; editConfig(); }, 500);
        });
        btn.addEventListener('pointerup', () => clearTimeout(timer));
        btn.addEventListener('pointerleave', () => clearTimeout(timer));

        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (held) return;
            const data = getEntryData(container);
            if (!data) return;
            if (isPublished(data.id) && !confirm('该图片已发送过，确定要重复发送吗？')) return;
            const titleUrl = data.sourceUrl || data.src;
            const content = data.title
                ? `[${escMd(data.title)}](${titleUrl})\n\n![](${data.src})`
                : `![](${data.src})`;
            btn.style.opacity = '0.5';
            try {
                await sendToMemos(content);
                markPublished(data.id);
                btn.style.opacity = '';
                btn.innerHTML = ICON_CHECK;
                btn.style.color = '#34c759';
                setTimeout(() => { btn.innerHTML = ICON_SEND; btn.style.color = ''; }, 1500);
            } catch (err) {
                console.error('[Folo→Memos]', err);
                btn.style.opacity = '';
                btn.style.color = '#ff3b30';
                setTimeout(() => { btn.style.color = ''; }, 1500);
            }
        });

        return btn;
    }

    function flash(btn, ok = true) {
        btn.style.opacity = '';
        btn.innerHTML = ok ? ICON_CHECK : ICON_SEND;
        btn.style.color = ok ? '#34c759' : '#ff3b30';
        setTimeout(() => { btn.innerHTML = ICON_SEND; btn.style.color = ''; }, 1500);
    }

    function flashColor(btn, ok = true) {
        const old = btn.style.color;
        btn.style.color = ok ? '#34c759' : '#ff3b30';
        setTimeout(() => { btn.style.color = old; }, 1500);
    }

    function createArticleBtn() {
        const btn = document.createElement('button');
        btn.className = 'no-drag-region pointer-events-auto inline-flex items-center justify-center rounded-md duration-200 hover:bg-theme-item-hover data-[state=open]:bg-theme-item-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 text-xl size-8';
        btn.type = 'button';
        btn.setAttribute('aria-label', '发送文章到 Memos');
        btn.innerHTML = ICON_SEND;

        let timer = null, held = false;
        btn.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            held = false;
            timer = setTimeout(() => { held = true; editConfig(); }, 500);
        });
        btn.addEventListener('pointerup', () => clearTimeout(timer));
        btn.addEventListener('pointerleave', () => clearTimeout(timer));

        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (held) return;
            btn.disabled = true;
            try {
                const data = await buildArticleMemo();
                if (isPublished(data.entryId) && !confirm('该文章已发送过，确定要重复发送吗？')) return;
                btn.style.opacity = '0.5';
                await sendToMemos(data.content);
                markPublished(data.entryId);
                flash(btn, true);
            } catch (err) {
                console.error('[Folo→Memos]', err);
                flash(btn, false);
            } finally {
                btn.disabled = false;
            }
        });

        return btn;
    }

    function isCopyTitleElement(el) {
        if (!el) return false;
        if (el.matches?.('button[data-command-id="entry:copy-title"]')) return true;
        return el.getAttribute?.('role') === 'menuitem' && normalizeText(el.textContent) === '复制标题';
    }

    function bindCopyTitle(el) {
        if (!el || !isCopyTitleElement(el) || el.hasAttribute(COPY_MARKER)) return;
        el.setAttribute(COPY_MARKER, '');
        if (el.matches?.('button')) el.setAttribute('aria-label', '复制标题和正文');
        else el.setAttribute('title', '复制标题和正文');
    }

    async function handleCopyTitleClick(e) {
        const isArticle = ARTICLES_RE.test(location.pathname);
        const isNotification = NOTIFICATIONS_RE.test(location.pathname);
        if (!isArticle && !isNotification) return;
        const btn = e.target.closest?.('button[data-command-id="entry:copy-title"], [role="menuitem"]');
        if (!isCopyTitleElement(btn)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if ('disabled' in btn) btn.disabled = true;
        try {
            const data = await (isNotification ? buildNotificationMemo() : buildArticleMemo());
            await navigator.clipboard.writeText(data.content);
            flashColor(btn, true);
        } catch (err) {
            console.error('[Folo copy]', err);
            flashColor(btn, false);
        } finally {
            if ('disabled' in btn) btn.disabled = false;
        }
    }

    /* ── inject ── */

    let _t = null;

    function inject() {
        if (PICTURES_RE.test(location.pathname)) {
            document.querySelectorAll('button[data-command-id="entry:star"]').forEach(star => {
                const c = star.parentElement;
                if (!c || c.hasAttribute(MARKER) || !getEntryData(c)) return;
                c.setAttribute(MARKER, '');
                const more = c.querySelector('button:not([data-command-id])');
                c.insertBefore(createBtn(c), more || null);
            });
        }

        if (NOTIFICATIONS_RE.test(location.pathname)) {
            document.querySelectorAll('button[data-command-id="entry:copy-title"], [role="menuitem"]')
                .forEach(bindCopyTitle);
        }

        if (ARTICLES_RE.test(location.pathname)) {
            const articleId = getArticleId();
            const copyBtn = document.querySelector('button[data-command-id="entry:copy-title"]');
            bindCopyTitle(copyBtn);

            const bar = copyBtn?.parentElement || document.querySelector('button[data-command-id="entry:star"]')?.parentElement;
            if (!bar) return;
            if (
                bar.getAttribute(ARTICLE_MARKER) === articleId
                && bar.querySelector('[data-folo-memos-article-btn]')
            ) return;
            bar.querySelector('[data-folo-memos-article-btn]')?.remove();
            bar.setAttribute(ARTICLE_MARKER, articleId || '');
            const share = bar.querySelector('button[data-command-id="entry:share"]');
            const btn = createArticleBtn();
            btn.setAttribute('data-folo-memos-article-btn', '');
            bar.insertBefore(btn, share || null);
        }
    }

    new MutationObserver(() => { clearTimeout(_t); _t = setTimeout(inject, 50); })
        .observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', handleCopyTitleClick, true);
    cleanupPublished();
    inject();
})();
