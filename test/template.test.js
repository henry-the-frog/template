import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Template } from '../src/index.js';

describe('Variables', () => {
  it('should render variables', () => {
    const t = new Template('Hello {{ name }}!');
    assert.equal(t.render({ name: 'World' }), 'Hello World!');
  });
  it('should handle missing variables', () => {
    assert.equal(new Template('{{ missing }}').render({}), '');
  });
  it('should render dot notation', () => {
    const t = new Template('{{ user.name }}');
    assert.equal(t.render({ user: { name: 'Henry' } }), 'Henry');
  });
  it('should escape HTML', () => {
    const t = new Template('{{ html }}');
    assert.equal(t.render({ html: '<script>alert(1)</script>' }), '&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  it('should render raw (unescaped)', () => {
    const t = new Template('{{{ html }}}');
    assert.equal(t.render({ html: '<b>bold</b>' }), '<b>bold</b>');
  });
});

describe('Conditionals', () => {
  it('should render if true', () => {
    const t = new Template('{% if show %}visible{% endif %}');
    assert.equal(t.render({ show: true }), 'visible');
    assert.equal(t.render({ show: false }), '');
  });
  it('should render if/else', () => {
    const t = new Template('{% if admin %}admin{% else %}user{% endif %}');
    assert.equal(t.render({ admin: true }), 'admin');
    assert.equal(t.render({ admin: false }), 'user');
  });
  it('should handle comparisons', () => {
    const t = new Template('{% if age > 18 %}adult{% endif %}');
    assert.equal(t.render({ age: 21 }), 'adult');
    assert.equal(t.render({ age: 15 }), '');
  });
});

describe('Loops', () => {
  it('should iterate arrays', () => {
    const t = new Template('{% for item in items %}{{ item }} {% endfor %}');
    assert.equal(t.render({ items: ['a', 'b', 'c'] }), 'a b c ');
  });
  it('should provide loop context', () => {
    const t = new Template('{% for x in items %}{{ loop.index }}{% endfor %}');
    assert.equal(t.render({ items: ['a', 'b', 'c'] }), '012');
  });
  it('should handle empty arrays', () => {
    const t = new Template('{% for x in items %}{{ x }}{% endfor %}');
    assert.equal(t.render({ items: [] }), '');
  });
  it('should access object properties in loop', () => {
    const t = new Template('{% for user in users %}{{ user.name }} {% endfor %}');
    assert.equal(t.render({ users: [{ name: 'A' }, { name: 'B' }] }), 'A B ');
  });
});

describe('Filters', () => {
  it('should apply upper filter', () => {
    assert.equal(new Template('{{ name | upper }}').render({ name: 'hello' }), 'HELLO');
  });
  it('should apply lower filter', () => {
    assert.equal(new Template('{{ name | lower }}').render({ name: 'HELLO' }), 'hello');
  });
  it('should apply capitalize', () => {
    assert.equal(new Template('{{ name | capitalize }}').render({ name: 'hello' }), 'Hello');
  });
  it('should chain filters', () => {
    assert.equal(new Template('{{ name | trim | upper }}').render({ name: '  hello  ' }), 'HELLO');
  });
  it('should apply length', () => {
    assert.equal(new Template('{{ items | length }}').render({ items: [1, 2, 3] }), '3');
  });
  it('should apply json', () => {
    assert.equal(new Template('{{ data | json }}').render({ data: { a: 1 } }), '{"a":1}');
  });
});

describe('Partials', () => {
  it('should include partials', () => {
    const t = new Template('Header: {% include "header" %} Footer', {
      partials: { header: 'Hello {{ name }}!' },
    });
    assert.equal(t.render({ name: 'World' }), 'Header: Hello World! Footer');
  });
});

describe('Nested structures', () => {
  it('should handle nested loops', () => {
    const t = new Template('{% for row in grid %}{% for cell in row %}{{ cell }}{% endfor %} {% endfor %}');
    assert.equal(t.render({ grid: [[1, 2], [3, 4]] }), '12 34 ');
  });
  it('should handle if inside loop', () => {
    const t = new Template('{% for n in nums %}{% if n > 2 %}{{ n }}{% endif %}{% endfor %}');
    assert.equal(t.render({ nums: [1, 2, 3, 4] }), '34');
  });
});

describe('Complex template', () => {
  it('should render full page', () => {
    const tmpl = `<h1>{{ title | upper }}</h1>
<ul>{% for item in items %}<li>{{ item.name }}{% if item.done %} ✓{% endif %}</li>{% endfor %}</ul>`;
    const html = new Template(tmpl).render({
      title: 'todos',
      items: [{ name: 'Buy milk', done: true }, { name: 'Code', done: false }],
    });
    assert.ok(html.includes('TODOS'));
    assert.ok(html.includes('Buy milk ✓'));
    assert.ok(html.includes('Code'));
    assert.ok(!html.includes('Code ✓'));
  });
});
