import type { ReactNode } from 'react';
import { Icon, cx } from './primitives';

/**
 * A safe, declarative element tree. Agents use it to build bespoke components
 * without sending executable code: only allow-listed tags and attributes render.
 */
export interface UINode {
  tag?: string;
  className?: string;
  text?: string;
  icon?: string;
  href?: string;
  src?: string;
  alt?: string;
  children?: UINode[];
}
const TAGS = new Set(['div', 'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'h1', 'h2', 'h3', 'h4', 'p', 'span', 'a', 'ul', 'ol', 'li', 'button', 'img', 'figure', 'figcaption', 'blockquote', 'strong', 'em', 'small', 'label', 'hr', 'dl', 'dt', 'dd', 'time', 'code']);
const safeUrl = (u?: string) => (u && /^(https?:|mailto:|tel:|#|\/|data:image\/(png|jpeg|webp|gif);)/i.test(u) ? u : undefined);

function renderNode(node: UINode, key: number): ReactNode {
  const tag = node.tag && TAGS.has(node.tag) ? node.tag : 'div';
  if (node.icon && !node.children?.length && !node.text && !node.tag) return <Icon key={key} name={node.icon} className={node.className} />;
  const Tag = tag as 'div';
  if (tag === 'img') return <img key={key} src={safeUrl(node.src)} alt={node.alt ?? ''} className={node.className} />;
  if (tag === 'hr') return <hr key={key} className={node.className} />;
  const extra = tag === 'a' ? { href: safeUrl(node.href) ?? '#' } : tag === 'button' ? { type: 'button' as const } : {};
  return (
    <Tag key={key} className={node.className} {...extra}>
      {node.icon && <Icon name={node.icon} />}
      {node.text}
      {node.children?.map(renderNode)}
    </Tag>
  );
}

export interface CustomProps { tree: UINode; className?: string }
export function Custom({ tree, className }: CustomProps) {
  return <div className={cx(className)}>{renderNode(tree, 0)}</div>;
}
