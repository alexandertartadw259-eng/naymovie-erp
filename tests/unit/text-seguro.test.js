import { describe, it, expect } from 'vitest';
import { esc, jsv, urlSegura } from '../../app/src/domain/text.js';

// Simula o navegador: o HTML decodifica as entidades do atributo, depois o JS avalia.
const decodifica = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

describe('jsv: valor seguro dentro de onclick', () => {
  it('texto com aspas, barra e tags volta igual, sem virar código', () => {
    const v = `Z');alert(1);//"\</script><img onerror=x>`;
    const attr = jsv(v);
    expect(attr).not.toMatch(/["<>']/);
    expect(new Function('return ' + decodifica(attr))()).toBe(v);
  });
  it('número continua número', () => {
    expect(jsv(42)).toBe('42');
    expect(jsv(undefined)).toBe('null');
  });
});

describe('esc e urlSegura', () => {
  it('esc também escapa apóstrofo', () => expect(esc(`a'b`)).toBe('a&#39;b'));
  it('urlSegura só aceita http(s), blob e imagem embutida', () => {
    expect(urlSegura('https://x/y.jpg')).toBe('https://x/y.jpg');
    expect(urlSegura('blob:http://a/1')).toBe('blob:http://a/1');
    expect(urlSegura('data:image/jpeg;base64,AA')).toBe('data:image/jpeg;base64,AA');
    expect(urlSegura('javascript:alert(1)')).toBe('');
    expect(urlSegura('data:text/html,<script>')).toBe('');
  });
});
