/**
 * Story 12.2 (#638, UX-DR54, ADR 0054): the Row primitive. An info part and a
 * controls part, each with its hook, so the shared stacking rule (Row.css) applies
 * to every row that uses it. The layout itself is checked in a browser
 * (`tests/e2e/rows-stack.spec.ts`); jsdom has no layout.
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, act } from '@testing-library/preact';
import { Row } from '../../../../src/ui/primitives/Row';
import { REFUSED_EVENT } from '../../../../src/ui/primitives/refused';

afterEach(() => cleanup());

describe('Row primitive (Story 12.2)', () => {
  it('renders the info part and the controls part with their hooks, in that order', () => {
    const { container } = render(<Row info={<span>GATHER</span>} controls={<button type="button">[+]</button>} data-role="gather" />);
    const row = container.querySelector('[data-row]')!;
    expect(row.getAttribute('data-role')).toBe('gather');
    const parts = [...row.children].map((c) => (c.hasAttribute('data-row-info') ? 'info' : c.hasAttribute('data-row-controls') ? 'controls' : '?'));
    expect(parts).toEqual(['info', 'controls']);
    expect(row.querySelector('[data-row-info]')!.textContent).toBe('GATHER');
    expect(row.querySelector('[data-row-controls] button')).not.toBeNull();
  });

  it('renders as a list item when asked, keeping its classes', () => {
    const { container } = render(
      <ul>
        <Row as="li" class="wrkr-role" info="x" controls="y" />
      </ul>,
    );
    const li = container.querySelector('li[data-row]')!;
    expect(li).not.toBeNull();
    expect(li.classList.contains('wrkr-role')).toBe(true);
    expect(li.classList.contains('row')).toBe(true);
  });

  it('renders its after part last, apart from the two parts', () => {
    const { container } = render(<Row info="SCOUTS" controls={<button type="button">RECRUIT</button>} after={<p data-note="">AUTO</p>} />);
    const row = container.querySelector('[data-row]')!;
    expect(row.lastElementChild!.querySelector('[data-note]')).not.toBeNull();
    expect(row.lastElementChild!.hasAttribute('data-row-info') || row.lastElementChild!.hasAttribute('data-row-controls')).toBe(false);
  });

  it('a row without controls has no controls part', () => {
    const { container } = render(<Row info="ROOMS" />);
    expect(container.querySelector('[data-row-controls]')).toBeNull();
  });

  it('shows its main control’s reason on one line under it, and nothing while that control is enabled (Story 12.3)', () => {
    const { container, rerender } = render(<Row info="GATHER" controls={<button type="button">[+]</button>} reason="no free workers" />);
    expect(container.querySelector('[data-reason]')!.textContent).toBe('no free workers');
    rerender(<Row info="GATHER" controls={<button type="button">[+]</button>} reason={false} />);
    expect(container.querySelector('[data-reason]')).toBeNull();
  });

  it('a tapped disabled control shows its own reason on the line, and the line flashes', () => {
    const { container } = render(<Row info="GATHER" controls={<button type="button" data-minus="">[−]</button>} reason="no free workers" />);
    act(() => {
      container.querySelector('[data-minus]')!.dispatchEvent(new CustomEvent(REFUSED_EVENT, { bubbles: true, detail: { reason: 'no gatherers' } }));
    });
    const line = container.querySelector('[data-reason]')!;
    expect(line.textContent).toBe('no gatherers');
    expect(line.hasAttribute('data-flash')).toBe(true);
  });

  it('a tap on a disabled control in its after part (a nested row) leaves its line alone', () => {
    const { container } = render(<Row info="SCOUTS" controls={<button type="button">RECRUIT</button>} reason="no free workers" after={<button type="button" data-nested="">[+]</button>} />);
    act(() => {
      container.querySelector('[data-nested]')!.dispatchEvent(new CustomEvent(REFUSED_EVENT, { bubbles: true, detail: { reason: 'at the most' } }));
    });
    const line = container.querySelector('[data-reason]')!;
    expect(line.textContent).toBe('no free workers');
    expect(line.hasAttribute('data-flash')).toBe(false);
  });

  it('a tapped reason clears once the main control is enabled again', () => {
    const view = (reason: string | false) => <Row info="GATHER" controls={<button type="button" data-plus="">[+]</button>} reason={reason} />;
    const { container, rerender } = render(view('no free workers'));
    act(() => {
      container.querySelector('[data-plus]')!.dispatchEvent(new CustomEvent(REFUSED_EVENT, { bubbles: true, detail: { reason: 'no free workers' } }));
    });
    rerender(view(false));
    expect(container.querySelector('[data-reason]')).toBeNull();
  });
});
