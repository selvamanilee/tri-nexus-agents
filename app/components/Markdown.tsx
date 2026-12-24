'use client';

import { useEffect, useId, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { sectionIcon } from './icons';
import rehypeTables from './rehypeTables';

let mermaidReady: Promise<typeof import('mermaid').default> | null = null;

function loadMermaid() {
  mermaidReady ??= import('mermaid').then(({ default: mermaid }) => {
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' });
    return mermaid;
  });
  return mermaidReady;
}

function MermaidDiagram({ code }: { code: string }) {
  const id = `m${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [svg, setSvg] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadMermaid()
      .then((mermaid) => mermaid.render(id, code))
      .then(({ svg }) => !cancelled && setSvg(svg))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [id, code]);

  if (failed || !svg) {
    return (
      <pre className={failed ? '' : 'pending'}>
        <code>{code}</code>
      </pre>
    );
  }
  // Mermaid output is sanitised by securityLevel: 'strict'.
  return <div className="diagram" dangerouslySetInnerHTML={{ __html: svg }} />;
}

export default function Markdown({ children, streaming = false }: { children: string; streaming?: boolean }) {
  return (
    <div className="markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeTables]}
        components={{
          table: ({ node: _node, ...props }) => (
            <div className="tableWrap">
              <table {...props} />
            </div>
          ),
          pre: ({ node, children: pre, ...props }) => {
            const code = node?.children[0];
            const className =
              code && code.type === 'element' ? String((code.properties.className as string[] | undefined)?.[0] ?? '') : '';
            if (!streaming && className === 'language-mermaid' && code && code.type === 'element') {
              const text = code.children.map((c) => (c.type === 'text' ? c.value : '')).join('');
              return <MermaidDiagram code={text.trim()} />;
            }
            return <pre {...props}>{pre}</pre>;
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}

type Section = { heading: string; subtitle: string; body: string };

const PLAIN_LINE = /^(?![|>#*+-]|\d+[.)]\s|```|~~~)\S/;

/** Splits a deliverable into one section per "##" heading, ignoring code fences. */
function splitSections(markdown: string): Section[] {
  const sections: Section[] = [];
  let current: { heading: string; lines: string[] } = { heading: '', lines: [] };
  let fence = false;

  for (const line of markdown.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const match = !fence && /^##\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) {
      sections.push({ heading: current.heading, subtitle: '', body: current.lines.join('\n') });
      current = { heading: match[1].replace(/\*\*/g, ''), lines: [] };
    } else if (!(sections.length === 0 && !current.heading && /^#\s/.test(line))) {
      current.lines.push(line);
    }
  }
  sections.push({ heading: current.heading, subtitle: '', body: current.lines.join('\n') });

  return sections
    .map((section) => {
      const lines = section.body.split('\n');
      const first = lines.findIndex((l) => l.trim());
      const candidate = first >= 0 ? lines[first].trim() : '';
      const rest = lines.slice(first + 1).join('\n').trim();
      // A short opening sentence followed by more content reads as the card subtitle.
      if (section.heading && candidate.length < 220 && PLAIN_LINE.test(candidate) && rest) {
        return { ...section, subtitle: candidate.replace(/\*\*/g, ''), body: rest };
      }
      return section;
    })
    .filter((s) => s.heading || s.body.trim());
}

type Subsection = { heading: string; body: string };

/** Splits a section body on "###" headings (outside code fences) into an intro and subsections. */
function splitSubsections(body: string): { intro: string; subs: Subsection[] } {
  const subs: Subsection[] = [];
  const intro: string[] = [];
  let fence = false;
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const match = !fence && /^###\s+(.+?)\s*#*\s*$/.exec(line);
    if (match) subs.push({ heading: match[1].replace(/\*\*/g, ''), body: '' });
    else if (subs.length) subs[subs.length - 1].body += `${line}\n`;
    else intro.push(line);
  }
  return { intro: intro.join('\n'), subs };
}

/** Widest table in the markdown, by column count. */
function maxTableColumns(markdown: string) {
  let max = 0;
  for (const line of markdown.split('\n')) {
    if (/^\s*\|.*\|\s*$/.test(line)) max = Math.max(max, line.trim().split('|').length - 2);
  }
  return max;
}

/**
 * Renders a deliverable as section cards. Short sections sit side by side; a section whose
 * "###" subsections each hold a table (e.g. option comparisons) shows them as a grid of sub-cards.
 */
export function DeliverableView({ markdown, streaming = false }: { markdown: string; streaming?: boolean }) {
  return (
    <div className="sections">
      {splitSections(markdown).map((section, index) => {
        const Icon = sectionIcon(section.heading);
        const { intro, subs } = splitSubsections(section.body);
        const cardGrid = !streaming && subs.length >= 2 && subs.every((s) => maxTableColumns(s.body) > 0);
        const wide = cardGrid || maxTableColumns(section.body) >= 4 || section.body.length > 1400 || !section.heading;
        return (
          <section key={`${index}-${section.heading}`} className={`sectionCard ${wide ? 'wide' : 'compact'}`}>
            {section.heading && (
              <header className="sectionHead">
                <span className="sectionIconTile">
                  <Icon size={18} aria-hidden />
                </span>
                <div>
                  <h3>{section.heading}</h3>
                  {section.subtitle && <p>{section.subtitle}</p>}
                </div>
              </header>
            )}
            {cardGrid ? (
              <>
                {intro.trim() && <Markdown>{intro}</Markdown>}
                <div className="subGrid">
                  {subs.map((sub, i) => {
                    const SubIcon = sectionIcon(sub.heading);
                    return (
                      <div key={`${i}-${sub.heading}`} className="subCard">
                        <h4>
                          <SubIcon size={16} aria-hidden /> {sub.heading}
                        </h4>
                        <Markdown>{sub.body}</Markdown>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <Markdown streaming={streaming}>{section.body}</Markdown>
            )}
          </section>
        );
      })}
    </div>
  );
}
