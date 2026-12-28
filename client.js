// @local/dsh-image-annotator — client bundle (web).
//
// Adds an "标注编辑" (Annotate & edit) row to the context menu of every chat
// image — thumbnails and the lightbox viewer both carry the image context-menu
// trigger — and opens a full-screen canvas annotation editor:
//   pen / highlight / rectangle / ellipse / arrow / text,
//   undo / redo / clear, copy to clipboard, export full-resolution PNG.
//
// Integration points (all additive, no shipped slot shadowed):
//   - ctx.contextMenus.register({ target: 'image', ... })     (dsh-client-ui-context-menu)
//   - ctx.slots.inject('contextMenu.icon', ...)               (menu row icon)
//   - ctx.slots.inject('shell.overlay', ...)                  (editor overlay, portal to body)
//   - ctx.locale.register(NS, { zh, en })                     (flat dot-keyed dictionaries)
window.__ModuleLoader__.load({
  id: '@local/dsh-image-annotator',
  factory: (require) => {
    const React = require('react');
    const { createPortal } = require('react-dom');
    const { createSnapshotStore } = require('@deepseek-ai/dsh-client-store');

    // dsh-client-ui-primitives is seeded into the shell bundle; tolerate absence.
    let primitives = null;
    try {
      primitives = require('@deepseek-ai/dsh-client-ui-primitives');
    } catch (err) {
      primitives = null;
    }
    const IconEdit = primitives ? primitives.IconEditOutlineRegular : null;
    const IconSave = primitives ? primitives.IconSaveOutlineRegular : null;
    const IconCopy = primitives ? primitives.IconCopyOutlineRegular : null;
    const IconClose = primitives ? primitives.IconCloseFillRegular : null;

    const NS = 'image-annotator';

    const zh = {
      'menu.annotate': '标注编辑',
      'editor.title': '图片标注',
      'tool.pen': '画笔',
      'tool.highlight': '高亮',
      'tool.rect': '矩形',
      'tool.ellipse': '椭圆',
      'tool.arrow': '箭头',
      'tool.text': '文字',
      'width.thin': '细',
      'width.medium': '中',
      'width.thick': '粗',
      'action.undo': '撤销',
      'action.redo': '重做',
      'action.clear': '清空',
      'action.save': '保存 PNG',
      'action.copy': '复制',
      'action.close': '关闭',
      'editor.loading': '正在加载图片…',
      'editor.error': '图片加载失败：可能是跨域限制或图片地址已失效。可右键其他图片重试。',
      'editor.copied': '已复制到剪贴板',
      'editor.copyFailed': '复制失败（浏览器不支持）',
      'editor.saved': '已保存 PNG',
      'editor.cleared': '已清空标注',
      'editor.hint': '在图片上拖动绘制 · Esc 关闭 · Ctrl/⌘+Z 撤销 · 双击任意聊天图片可再次进入标注',
      'menu.noUrl': '这张图片没有可用的地址',
    };
    const en = {
      'menu.annotate': 'Annotate & edit',
      'editor.title': 'Image annotation',
      'tool.pen': 'Pen',
      'tool.highlight': 'Highlight',
      'tool.rect': 'Rectangle',
      'tool.ellipse': 'Ellipse',
      'tool.arrow': 'Arrow',
      'tool.text': 'Text',
      'width.thin': 'Thin',
      'width.medium': 'Medium',
      'width.thick': 'Thick',
      'action.undo': 'Undo',
      'action.redo': 'Redo',
      'action.clear': 'Clear',
      'action.save': 'Save PNG',
      'action.copy': 'Copy',
      'action.close': 'Close',
      'editor.loading': 'Loading image…',
      'editor.error': 'Failed to load the image (cross-origin restriction or expired link). Right-click another image to retry.',
      'editor.copied': 'Copied to clipboard',
      'editor.copyFailed': 'Copy failed (unsupported by this browser)',
      'editor.saved': 'PNG saved',
      'editor.cleared': 'All annotations cleared',
      'editor.hint': 'Drag on the image to draw · Esc closes · Ctrl/⌘+Z undoes · double-click any chat image to reopen',
      'menu.noUrl': 'No usable URL for this image',
    };

    // Shared editor session store: null | { url, name, key }
    const editorStore = createSnapshotStore(null);

    const TOOLS = [
      { id: 'pen', key: 'tool.pen' },
      { id: 'highlight', key: 'tool.highlight' },
      { id: 'rect', key: 'tool.rect' },
      { id: 'ellipse', key: 'tool.ellipse' },
      { id: 'arrow', key: 'tool.arrow' },
      { id: 'text', key: 'tool.text' },
    ];
    const PALETTE = ['#E30613', '#F5A623', '#F8E71C', '#2ECC40', '#2F6FDE', '#FFFFFF', '#1A2129'];
    const WIDTHS = [
      { id: 'thin', mult: 1 },
      { id: 'medium', mult: 2 },
      { id: 'thick', mult: 4 },
    ];

    function drawArrow(ctx, a, b, width) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const head = Math.max(12, width * 4);
      const bx = b.x - ux * head * 0.7;
      const by = b.y - uy * head * 0.7;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(bx - uy * head, by + ux * head);
      ctx.lineTo(bx + uy * head, by - ux * head);
      ctx.closePath();
      ctx.fill();
    }

    // Strokes live in image pixel space so display and export share one code path.
    function drawStroke(ctx, s) {
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (s.tool === 'highlight') ctx.globalAlpha = 0.35;
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      switch (s.tool) {
        case 'pen':
        case 'highlight': {
          const pts = s.points;
          if (!pts || !pts.length) break;
          if (pts.length === 1) {
            ctx.beginPath();
            ctx.arc(pts[0].x, pts[0].y, s.width / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.stroke();
          }
          break;
        }
        case 'rect': {
          const x = Math.min(s.start.x, s.end.x);
          const y = Math.min(s.start.y, s.end.y);
          const w = Math.abs(s.end.x - s.start.x);
          const h = Math.abs(s.end.y - s.start.y);
          ctx.strokeRect(x, y, w, h);
          break;
        }
        case 'ellipse':
          ctx.beginPath();
          ctx.ellipse(
            (s.start.x + s.end.x) / 2,
            (s.start.y + s.end.y) / 2,
            Math.abs(s.end.x - s.start.x) / 2,
            Math.abs(s.end.y - s.start.y) / 2,
            0,
            0,
            Math.PI * 2,
          );
          ctx.stroke();
          break;
        case 'arrow':
          drawArrow(ctx, s.start, s.end, s.width);
          break;
        case 'text':
          ctx.font = s.width + 'px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
          ctx.textBaseline = 'top';
          ctx.fillText(s.text, s.x, s.y);
          break;
        default:
          break;
      }
      ctx.restore();
    }

    function EditorScreen({ session, dismiss, t }) {
      const tt = typeof t === 'function' ? t : (k) => k;
      const [img, setImg] = React.useState(null);
      const [error, setError] = React.useState(false);
      const [viewport, setViewport] = React.useState({ w: window.innerWidth, h: window.innerHeight });
      const [tool, setTool] = React.useState('pen');
      const [color, setColor] = React.useState(PALETTE[0]);
      const [widthId, setWidthId] = React.useState('medium');
      const [strokes, setStrokes] = React.useState([]);
      const [undone, setUndone] = React.useState([]);
      const [status, setStatus] = React.useState(null);
      const [textEdit, setTextEdit] = React.useState(null);
      const [tick, setTick] = React.useState(0);

      const draftRef = React.useRef(null);
      const canvasRef = React.useRef(null);
      const strokesRef = React.useRef(strokes);
      strokesRef.current = strokes;
      const undoneRef = React.useRef(undone);
      undoneRef.current = undone;
      const textEditRef = React.useRef(null);
      React.useEffect(() => {
        textEditRef.current = textEdit;
      }, [textEdit]);
      const statusTimerRef = React.useRef(null);

      const notify = React.useCallback((msg) => {
        setStatus(msg);
        if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
        statusTimerRef.current = setTimeout(() => setStatus(null), 2600);
      }, []);

      // Load the image; only cross-origin http(s) gets crossOrigin (blob:/data: untouched).
      React.useEffect(() => {
        let cancelled = false;
        const image = new Image();
        try {
          const u = new URL(session.url, window.location.href);
          if ((u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== window.location.origin) {
            image.crossOrigin = 'anonymous';
          }
        } catch (err) {
          /* keep defaults */
        }
        image.onload = () => {
          if (!cancelled) {
            setImg(image);
            setError(false);
          }
        };
        image.onerror = () => {
          if (!cancelled) setError(true);
        };
        image.src = session.url;
        return () => {
          cancelled = true;
          image.onload = null;
          image.onerror = null;
        };
      }, [session.url]);

      // Refit on window resize.
      React.useEffect(() => {
        const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);

      const undo = React.useCallback(() => {
        const list = strokesRef.current;
        if (!list.length) return;
        const last = list[list.length - 1];
        setStrokes(list.slice(0, -1));
        setUndone((u) => [...u, last]);
      }, []);
      const redo = React.useCallback(() => {
        const list = undoneRef.current;
        if (!list.length) return;
        const last = list[list.length - 1];
        setUndone(list.slice(0, -1));
        setStrokes((s) => [...s, last]);
      }, []);
      const clearAll = React.useCallback(() => {
        if (!strokesRef.current.length) return;
        setStrokes([]);
        setUndone([]);
        notify(tt('editor.cleared'));
      }, [notify, tt]);

      // Keyboard: Esc closes (or cancels text), Ctrl/Cmd+Z undo, +Shift/⌘Y redo.
      React.useEffect(() => {
        const onKey = (e) => {
          const target = e.target;
          if (target && target.closest && target.closest('input, textarea, [contenteditable]')) return;
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            if (textEditRef.current) {
              textEditRef.current = null; // cancel text: prevent the unmount blur from committing
              setTextEdit(null);
            } else dismiss();
            return;
          }
          const mod = e.ctrlKey || e.metaKey;
          if (!mod) return;
          const k = e.key.toLowerCase();
          if (k === 'z') {
            e.preventDefault();
            e.stopPropagation();
            if (e.shiftKey) redo();
            else undo();
          } else if (k === 'y') {
            e.preventDefault();
            e.stopPropagation();
            redo();
          }
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
      }, [dismiss, undo, redo]);

      // Fit the image into the stage (allow upscale to 4x for tiny images).
      const geometry = React.useMemo(() => {
        if (!img || !img.naturalWidth) return null;
        const availW = Math.max(200, viewport.w - 64);
        const availH = Math.max(160, viewport.h - 176);
        const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight);
        const eff = Math.min(scale, 4);
        return {
          scale: eff,
          cssW: Math.round(img.naturalWidth * eff),
          cssH: Math.round(img.naturalHeight * eff),
          factor: Math.max(1, img.naturalWidth / 900),
        };
      }, [img, viewport]);

      // Paint. Canvas transform maps image coords -> device px; strokes are drawn
      // in image space, so a single drawStroke serves both display and export.
      React.useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !img || !geometry) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.round(geometry.cssW * dpr);
        canvas.height = Math.round(geometry.cssH * dpr);
        const ctx = canvas.getContext('2d');
        ctx.setTransform(geometry.scale * dpr, 0, 0, geometry.scale * dpr, 0, 0);
        ctx.clearRect(0, 0, img.naturalWidth, img.naturalHeight);
        // checkerboard for transparent images
        const cell = Math.max(10, Math.round(img.naturalWidth / 24));
        for (let y = 0; y < img.naturalHeight; y += cell) {
          for (let x = 0; x < img.naturalWidth; x += cell) {
            ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.13)';
            ctx.fillRect(x, y, cell, cell);
          }
        }
        ctx.drawImage(img, 0, 0);
        for (const s of strokes) drawStroke(ctx, s);
        if (draftRef.current) drawStroke(ctx, draftRef.current);
      }, [img, geometry, strokes, tick]);

      const widthMult = WIDTHS.find((w) => w.id === widthId).mult;

      const toImagePt = (e) => {
        const rect = canvasRef.current.getBoundingClientRect();
        return {
          x: (e.clientX - rect.left) / geometry.scale,
          y: (e.clientY - rect.top) / geometry.scale,
        };
      };

      const onPointerDown = (e) => {
        if (!img || !geometry || e.button !== 0) return;
        const pt = toImagePt(e);
        if (tool === 'text') {
          setTextEdit({ x: pt.x, y: pt.y });
          return;
        }
        const base = 3 * geometry.factor * widthMult;
        draftRef.current = {
          id: Date.now(),
          tool,
          color,
          width: tool === 'highlight' ? base * 2.6 : base,
          points: [{ x: pt.x, y: pt.y }],
          start: { x: pt.x, y: pt.y },
          end: { x: pt.x, y: pt.y },
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        setTick((v) => v + 1);
      };
      const onPointerMove = (e) => {
        const draft = draftRef.current;
        if (!draft || !geometry) return;
        const pt = toImagePt(e);
        if (draft.tool === 'pen' || draft.tool === 'highlight') {
          const pts = draft.points;
          const last = pts[pts.length - 1];
          if (Math.abs(pt.x - last.x) < 1.5 && Math.abs(pt.y - last.y) < 1.5) return;
          pts.push(pt);
        } else {
          draft.end = pt;
        }
        setTick((v) => v + 1);
      };
      const onPointerUp = () => {
        const draft = draftRef.current;
        if (!draft) return;
        draftRef.current = null;
        const shapeLike = draft.tool === 'rect' || draft.tool === 'ellipse' || draft.tool === 'arrow';
        if (shapeLike && Math.hypot(draft.end.x - draft.start.x, draft.end.y - draft.start.y) < 5) {
          setTick((v) => v + 1);
          return; // discard accidental clicks
        }
        setStrokes((s) => [...s, draft]);
        setUndone([]);
        setTick((v) => v + 1);
      };

      const commitText = (value) => {
        const edit = textEditRef.current;
        if (!edit) return;
        textEditRef.current = null; // guard against a second commit from unmount blur
        const text = String(value || '').trim();
        if (text) {
          setStrokes((s) => [
            ...s,
            {
              id: Date.now(),
              tool: 'text',
              color,
              width: Math.round(18 * geometry.factor * widthMult),
              text,
              x: edit.x,
              y: edit.y,
            },
          ]);
          setUndone([]);
        }
        setTextEdit(null);
      };

      const exportPng = React.useCallback(() => {
        if (!img) return;
        const out = document.createElement('canvas');
        out.width = img.naturalWidth;
        out.height = img.naturalHeight;
        const octx = out.getContext('2d');
        octx.drawImage(img, 0, 0);
        for (const s of strokes) drawStroke(octx, s);
        out.toBlob((blob) => {
          if (!blob) return;
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          const base = String(session.name || 'image')
            .replace(/\.[^.]+$/, '')
            .replace(/[\\/:*?"<>|]/g, '_');
          a.href = url;
          a.download = base + '-标注.png';
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
          notify(tt('editor.saved'));
        }, 'image/png');
      }, [img, strokes, session.name, notify, tt]);

      const copyPng = React.useCallback(async () => {
        if (!img) return;
        const out = document.createElement('canvas');
        out.width = img.naturalWidth;
        out.height = img.naturalHeight;
        const octx = out.getContext('2d');
        octx.drawImage(img, 0, 0);
        for (const s of strokes) drawStroke(octx, s);
        const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
        if (!blob) return;
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
          notify(tt('editor.copied'));
        } catch (err) {
          notify(tt('editor.copyFailed'));
        }
      }, [img, strokes, notify, tt]);

      // ---- render ----
      const btn = (cls, title, onClick, content, active) =>
        React.createElement(
          'button',
          { className: cls + (active ? ' is-active' : ''), type: 'button', title, onClick },
          content,
        );

      const toolbar = React.createElement(
        'div',
        { className: 'ia-toolbar' },
        React.createElement('span', { className: 'ia-title' }, tt('editor.title')),
        React.createElement('span', { className: 'ia-sep' }),
        TOOLS.map((tl) => btn('ia-btn', tt(tl.key), () => setTool(tl.id), tt(tl.key), tool === tl.id)),
        React.createElement('span', { className: 'ia-sep' }),
        PALETTE.map((c) =>
          React.createElement('button', {
            key: c,
            type: 'button',
            className: 'ia-color' + (color === c ? ' is-active' : ''),
            style: { background: c },
            title: c,
            onClick: () => setColor(c),
          }),
        ),
        React.createElement('span', { className: 'ia-sep' }),
        WIDTHS.map((w) => btn('ia-btn', tt(w.key), () => setWidthId(w.id), tt(w.key), widthId === w.id)),
        React.createElement('span', { className: 'ia-sep' }),
        btn('ia-btn', tt('action.undo'), undo, tt('action.undo'), false),
        btn('ia-btn', tt('action.redo'), redo, tt('action.redo'), false),
        btn('ia-btn', tt('action.clear'), clearAll, tt('action.clear'), false),
        React.createElement('span', { className: 'ia-spacer' }),
        status ? React.createElement('span', { className: 'ia-status' }, status) : null,
        btn('ia-btn', tt('action.copy'), copyPng, IconCopy ? React.createElement(IconCopy) : tt('action.copy'), false),
        btn('ia-btn', tt('action.save'), exportPng, IconSave ? React.createElement(IconSave) : tt('action.save'), false),
        btn('ia-btn', tt('action.close'), dismiss, IconClose ? React.createElement(IconClose) : '×', false),
      );

      const stageContent = error
        ? React.createElement('div', { className: 'ia-error' }, tt('editor.error'))
        : img && geometry
          ? React.createElement(
              'div',
              { className: 'ia-frame', style: { width: geometry.cssW, height: geometry.cssH } },
              React.createElement('canvas', {
                ref: canvasRef,
                className: 'ia-canvas',
                style: {
                  width: geometry.cssW,
                  height: geometry.cssH,
                  cursor: tool === 'text' ? 'text' : 'crosshair',
                },
                onPointerDown,
                onPointerMove,
                onPointerUp,
                onPointerCancel: onPointerUp,
              }),
              textEdit
                ? React.createElement('input', {
                    className: 'ia-text-input',
                    autoFocus: true,
                    style: {
                      left: Math.round(textEdit.x * geometry.scale),
                      top: Math.round(textEdit.y * geometry.scale),
                      fontSize: Math.max(12, 18 * geometry.factor * widthMult * geometry.scale),
                      color,
                    },
                    placeholder: tt('tool.text'),
                    onKeyDown: (e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitText(e.currentTarget.value);
                      } else if (e.key === 'Escape') {
                        e.stopPropagation();
                        textEditRef.current = null; // cancel without committing on blur
                        setTextEdit(null);
                      } else {
                        e.stopPropagation();
                      }
                    },
                    onBlur: (e) => commitText(e.currentTarget.value),
                  })
                : null,
            )
          : React.createElement('div', { className: 'ia-loading' }, tt('editor.loading'));

      return React.createElement(
        'div',
        { className: 'ia-root' },
        toolbar,
        React.createElement('div', { className: 'ia-stage' }, stageContent),
        React.createElement('div', { className: 'ia-hint' }, tt('editor.hint')),
      );
    }

    // Snapshot store to render hook; module-scope identities keep the subscription stable.
    const subscribeEditor = editorStore.subscribe;
    const getEditorSnapshot = editorStore.getSnapshot;
    function useEditorSession() {
      return React.useSyncExternalStore(subscribeEditor, getEditorSnapshot);
    }

    function EditorOverlay({ dismiss, t }) {
      const session = useEditorSession();
      if (!session) return null;
      return createPortal(
        React.createElement(EditorScreen, { key: session.key, session, dismiss, t }),
        document.body,
      );
    }

    const CSS = [
      '.ia-root{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;background:rgba(9,11,15,0.96);color:#e8eaf0;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;outline:none}',
      '.ia-root button{font-family:inherit}',
      '.ia-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:8px 12px;background:rgba(19,23,30,0.98);border-bottom:1px solid rgba(255,255,255,0.08);user-select:none}',
      '.ia-title{font-weight:600;font-size:13px;margin-right:4px;opacity:0.9;white-space:nowrap}',
      '.ia-sep{width:1px;height:20px;background:rgba(255,255,255,0.14);margin:0 2px;flex:none}',
      '.ia-spacer{flex:1}',
      '.ia-btn{border:1px solid transparent;background:transparent;color:#cfd5e0;padding:5px 10px;border-radius:6px;font-size:12px;cursor:pointer;display:inline-flex;align-items:center;gap:4px;line-height:1;white-space:nowrap}',
      '.ia-btn svg{width:14px;height:14px}',
      '.ia-btn:hover{background:rgba(255,255,255,0.08)}',
      '.ia-btn.is-active{background:rgba(227,6,19,0.18);color:#ff7b84;border-color:rgba(227,6,19,0.55)}',
      '.ia-color{width:18px;height:18px;border-radius:50%;border:2px solid rgba(255,255,255,0.25);cursor:pointer;padding:0;flex:none}',
      '.ia-color.is-active{border-color:#ffffff;box-shadow:0 0 0 2px rgba(227,6,19,0.75)}',
      '.ia-status{font-size:12px;color:#9fd8a8;white-space:nowrap}',
      '.ia-stage{flex:1;overflow:auto;display:flex;min-height:0;padding:12px}',
      '.ia-frame{position:relative;margin:auto;flex:none;box-shadow:0 8px 40px rgba(0,0,0,0.5)}',
      '.ia-canvas{display:block;touch-action:none}',
      '.ia-loading,.ia-error{margin:auto;color:#9aa3b2;font-size:14px;padding:24px;text-align:center}',
      '.ia-error{color:#ff8a94;max-width:480px;line-height:1.7}',
      '.ia-hint{padding:6px 12px;text-align:center;font-size:12px;color:#7a8494;background:rgba(19,23,30,0.98);border-top:1px solid rgba(255,255,255,0.06)}',
      '.ia-text-input{position:absolute;background:rgba(0,0,0,0.25);border:1px dashed rgba(255,255,255,0.6);outline:none;padding:2px 6px;min-width:140px;font-family:inherit;line-height:1.3;z-index:2}',
    ].join('\n');

    const inject = ['slots', 'locale', 'contextMenus'];
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'image-annotator: locale dictionaries');
      const t = ctx.locale.bind(NS);

      ctx.effect(() => {
        const el = document.createElement('style');
        el.setAttribute('data-plugin', '@local/dsh-image-annotator');
        el.textContent = CSS;
        document.head.appendChild(el);
        return () => {
          el.remove();
        };
      }, 'image-annotator: stylesheet');

      if (IconEdit) {
        ctx.slots.inject('contextMenu.icon', function* () {
          yield ctx.slots.register({ name: 'contextMenu.icon', key: 'image-annotator.annotate' }, IconEdit);
        });
      }

      function openEditor(target) {
        if (!target || !target.url) {
          ctx.contextMenus.notify(t('menu.noUrl'), false);
          return false;
        }
        editorStore.set({ url: target.url, name: target.name || 'image', key: Date.now() });
        return true;
      }

      ctx.effect(
        () =>
          ctx.contextMenus.register({
            id: 'image-annotator.image',
            target: 'image',
            order: 50,
            resolve: (target) => [
              {
                id: 'annotate',
                label: t('menu.annotate'),
                icon: IconEdit ? { key: 'image-annotator.annotate' } : undefined,
                run: () => {
                  openEditor(target);
                },
              },
            ],
          }),
        'image-annotator: image context menu',
      );

      // Double-click a chat image to open the editor; small icons stay untouched.
      ctx.effect(() => {
        function nameOfImage(img) {
          try {
            const path = new URL(img.currentSrc || img.src, location.href).pathname;
            const base = decodeURIComponent(path.split('/').pop() || '');
            return base.replace(/\.[a-z0-9]+$/i, '') || 'image';
          } catch (err) {
            return 'image';
          }
        }
        function onDoubleClick(event) {
          const node = event.target;
          if (!node || node.tagName !== 'IMG') return;
          if (editorStore.getSnapshot()) return;
          if (node.closest('.ia-root')) return;
          const src = node.currentSrc || node.src;
          const width = node.naturalWidth || node.width || 0;
          const height = node.naturalHeight || node.height || 0;
          if (!src || width < 64 || height < 64) return;
          if (openEditor({ url: src, name: nameOfImage(node) })) {
            // We consumed the gesture: keep other layers from also reacting to it.
            event.stopPropagation();
            event.preventDefault();
          }
        }
        document.addEventListener('dblclick', onDoubleClick, true);
        return () => document.removeEventListener('dblclick', onDoubleClick, true);
      }, 'image-annotator: double-click to annotate');

      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register(
          {
            name: 'shell.overlay',
            id: 'image-annotator',
            locale: NS,
            inject: () => ({
              t,
              dismiss: () => editorStore.set(null),
            }),
          },
          EditorOverlay,
        ),
      );
    }
    return { inject, apply };
  },
});
