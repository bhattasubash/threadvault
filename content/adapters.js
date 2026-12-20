(function initThreadVaultAdapters() {
  const ADAPTERS = {
    chatgpt: {
      id: 'chatgpt',
      label: 'ChatGPT',
      composerSelectors: [
        'div.ProseMirror[role="textbox"][contenteditable="true"]',
        '[aria-label="Ask ChatGPT"][contenteditable="true"]',
        '#prompt-textarea',
        'div[contenteditable="true"][id="prompt-textarea"]',
        'form textarea'
      ],
      extractMessages() {
        const roleNodes = Array.from(document.querySelectorAll('[data-message-author-role]'));
        if (roleNodes.length > 0) {
          return roleNodes
            .map((node) => ({
              role: node.getAttribute('data-message-author-role') === 'user' ? 'user' : 'assistant',
              text: (node.innerText || '').trim(),
              el: node
            }))
            .filter((m) => m.text.length > 0);
        }
        const turns = Array.from(document.querySelectorAll('article[data-testid^="conversation-turn"]'));
        return turns
          .map((el, idx) => ({
            role: idx % 2 === 0 ? 'user' : 'assistant',
            text: (el.innerText || '').trim(),
            el
          }))
          .filter((m) => m.text.length > 0);
      },
      getTitle() {
        return document.title.replace(/\s*\|\s*ChatGPT$/i, '').replace(/\s*-\s*ChatGPT$/i, '').trim() || 'ChatGPT Conversation';
      }
    },

    claude: {
      id: 'claude',
      label: 'Claude',
      composerSelectors: [
        '[data-testid="chat-input"][contenteditable="true"]',
        'div#box.tiptap.ProseMirror[role="textbox"]',
        'div.ProseMirror[contenteditable="true"]',
        'fieldset div[contenteditable="true"]'
      ],
      extractMessages() {
        const nodes = Array.from(
          document.querySelectorAll('[data-testid="user-message"], [data-testid="assistant-message"], .font-claude-message, .font-claude-response')
        );
        if (nodes.length > 0) {
          return nodes
            .map((el) => ({
              role: el.matches('[data-testid="user-message"]') ? 'user' : 'assistant',
              text: (el.innerText || '').trim(),
              el
            }))
            .filter((m) => m.text.length > 0);
        }
        return [];
      },
      getTitle() {
        return document.title.replace(/\s*-\s*Claude$/i, '').trim() || 'Claude Conversation';
      }
    },

    gemini: {
      id: 'gemini',
      label: 'Gemini',
      composerSelectors: [
        'div[data-test-id="prompt-input"][role="textbox"][contenteditable="true"]',
        '[data-lexical-editor="true"][contenteditable="true"]',
        '[aria-label="Ask Gemini"][contenteditable="true"]',
        'rich-textarea div[contenteditable="true"]',
        '.ql-editor[contenteditable="true"]',
        'div[contenteditable="true"][role="textbox"]'
      ],
      extractMessages() {
        const nodes = Array.from(
          document.querySelectorAll('user-query, model-response, [data-test-id="user-query"], .user-query-container, .query-text, .model-response-text, message-content')
        );
        const deduped = [];
        const seen = new Set();
        for (const el of nodes) {
          const container = el.closest('user-query, model-response, [data-test-id="user-query"], .user-query-container, response-container') || el;
          if (seen.has(container)) continue;
          seen.add(container);
          const text = (container.innerText || '').trim();
          if (!text) continue;
          const isUser =
            container.tagName.toLowerCase() === 'user-query' ||
            container.matches('[data-test-id="user-query"], .user-query-container') ||
            container.classList.contains('query-text');
          deduped.push({ role: isUser ? 'user' : 'assistant', text, el: container });
        }
        return deduped;
      },
      getTitle() {
        return document.title.replace(/\s*-\s*Google Gemini$/i, '').replace(/^Gemini\s*-\s*/i, '').trim() || 'Gemini Conversation';
      }
    }
  };

  function getPlatformId() {
    const host = location.hostname;
    if (/chatgpt\.com$|chat\.openai\.com$/i.test(host)) return 'chatgpt';
    if (/claude\.ai$/i.test(host)) return 'claude';
    if (/gemini\.google\.com$/i.test(host)) return 'gemini';
    return null;
  }

  function getActiveAdapter() {
    const id = getPlatformId();
    return id ? ADAPTERS[id] : null;
  }

  function findComposer(adapter) {
    if (!adapter) return null;
    for (const sel of adapter.composerSelectors) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return document.querySelector('div[contenteditable="true"], textarea');
  }

  function insertTextIntoComposer(composer, text) {
    if (!composer) return false;
    composer.focus();

    if (composer.tagName === 'TEXTAREA' || composer.tagName === 'INPUT') {
      const existing = composer.value || '';
      const nextValue = existing.startsWith('/') ? text : existing ? `${existing}\n${text}` : text;
      const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
      if (setter) setter.call(composer, nextValue);
      else composer.value = nextValue;
      composer.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }

    // ContentEditable (ProseMirror / Quill / ChatGPT div)
    const current = (composer.innerText || '').trim();
    const textToInsert = current.startsWith('/') ? text : (current.length > 0 ? `\n${text}` : text);

    if (current.startsWith('/')) {
      const range = document.createRange();
      range.selectNodeContents(composer);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }

    let ok = false;
    try {
      ok = document.execCommand('insertText', false, textToInsert);
    } catch {
      ok = false;
    }

    // Fallback for strict editors where execCommand returns false or leaves content unchanged
    const afterText = (composer.innerText || '').trim();
    if (!ok || !afterText.includes(text.slice(0, Math.min(16, text.length)))) {
      if (current.startsWith('/')) {
        composer.textContent = '';
      }
      const lines = textToInsert.split('\n');
      for (const line of lines) {
        const p = document.createElement('p');
        p.textContent = line || '\u200B';
        composer.appendChild(p);
      }
    }

    composer.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: text }));
    composer.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }

  window.ThreadVaultAdapters = {
    getPlatformId,
    getActiveAdapter,
    findComposer,
    insertTextIntoComposer
  };
})();
