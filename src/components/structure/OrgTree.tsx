import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getInstagramProfileUrl, type OrgTreeNode } from '../../lib/cmsLogic';
import type { ClassOfficerRecord, StudentRecord } from '../../lib/types';
import { EducatorEmblemSvg } from '../home/HabitsAnd5SSection';

interface OrgTreeProps {
  roots: OrgTreeNode[];
  students: StudentRecord[];
  onSelectOfficer: (officer: ClassOfficerRecord) => void;
}

interface EdgePath {
  key: string;
  d: string;
  len: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

function getRolePillStyle(officer: ClassOfficerRecord): {
  cardBg: string;
  pillBg: string;
} {
  if (officer.isHomeroom) {
    return {
      cardBg: 'bg-[#EAF1F8]',
      pillBg: 'bg-[#F5A31A] text-[#17365D]',
    };
  }
  const lower = officer.role.toLowerCase();
  if (lower.includes('ketua') && !lower.includes('wakil')) {
    return {
      cardBg: 'bg-white',
      pillBg: 'bg-[#17365D] text-white',
    };
  }
  if (lower.includes('wakil')) {
    return {
      cardBg: 'bg-white',
      pillBg: 'bg-[#245A92] text-white',
    };
  }
  return {
    cardBg: 'bg-white',
    pillBg: 'bg-[#EAF1F8] text-[#17365D]',
  };
}

function collectEdges(nodes: OrgTreeNode[]): Array<{ parentId: string; childId: string }> {
  const edges: Array<{ parentId: string; childId: string }> = [];
  const walk = (node: OrgTreeNode) => {
    for (const child of node.children) {
      edges.push({ parentId: node.officer.id, childId: child.officer.id });
      walk(child);
    }
  };
  for (const root of nodes) walk(root);
  return edges;
}

function OrgNodeCard({
  node,
  students,
  visible,
  onSelect,
  desktopWidthClass,
}: {
  node: OrgTreeNode;
  students: StudentRecord[];
  visible: boolean;
  onSelect: (officer: ClassOfficerRecord) => void;
  desktopWidthClass?: string;
}) {
  const { officer, depth } = node;
  const linked = officer.studentId
    ? students.find((s) => s.id === officer.studentId)
    : undefined;
  const photoUrl = linked?.hidePhoto ? '' : officer.photoUrl || linked?.photoUrl || '';
  const photoAlt = linked?.hidePhoto
    ? ''
    : officer.photoAlt || linked?.photoAlt || `${officer.name} - ${officer.role}`;
  const styles = getRolePillStyle(officer);
  const igHandle = linked?.instagramHandle && getInstagramProfileUrl(linked.instagramHandle)
    ? linked.instagramHandle
    : '';

  return (
    <button
      type="button"
      data-org-node-id={officer.id}
      onClick={() => onSelect(officer)}
      aria-label={`Buka kartu identitas ${officer.name}, ${officer.role}`}
      style={{
        transitionDelay: visible ? `${Math.min(depth, 5) * 70}ms` : '0ms',
      }}
      className={`group relative ${desktopWidthClass || 'w-full'} min-h-[44px] rounded-[22px] ${styles.cardBg} border border-[#17365D]/15 hover:border-[#17365D] focus-visible:border-[#17365D] hover:-translate-y-0.5 px-4 py-4 text-center transition-all duration-300 cursor-pointer flex flex-col items-center ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      }`}
    >
      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#17365D]/15 bg-[#EAF1F8] shrink-0">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={photoAlt}
            width={128}
            height={128}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover"
          />
        ) : (
          <EducatorEmblemSvg role={officer.role} />
        )}
      </div>

      <span
        className={`mt-3 inline-block rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider leading-none ${styles.pillBg}`}
      >
        {officer.role}
      </span>

      <span className="mt-2.5 text-sm sm:text-base font-extrabold text-[#17365D] leading-snug line-clamp-2">
        {officer.name}
      </span>

      {linked && (
        <span className="mt-1 font-mono text-[11px] font-semibold text-[#245A92] tabular-nums">
          #{String(linked.number).padStart(2, '0')}
          {igHandle ? ` · ${igHandle}` : ''}
        </span>
      )}
    </button>
  );
}

function DesktopTreeBranch({
  node,
  students,
  visible,
  onSelect,
}: {
  node: OrgTreeNode;
  students: StudentRecord[];
  visible: boolean;
  onSelect: (officer: ClassOfficerRecord) => void;
}) {
  const childCount = node.children.length;
  const manyChildren = childCount >= 4;

  return (
    <div className="flex flex-col items-center">
      <OrgNodeCard
        node={node}
        students={students}
        visible={visible}
        onSelect={onSelect}
        desktopWidthClass={manyChildren ? 'w-[205px] xl:w-[232px]' : 'w-[228px] xl:w-[248px]'}
      />

      {childCount > 0 && (
        <div
          className={`mt-10 flex flex-wrap justify-center items-start ${
            manyChildren ? 'gap-3 xl:gap-5' : 'gap-6 xl:gap-8'
          }`}
        >
          {node.children.map((child) => (
            <DesktopTreeBranch
              key={child.officer.id}
              node={child}
              students={students}
              visible={visible}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MobileTreeBranch({
  node,
  students,
  visible,
  onSelect,
}: {
  node: OrgTreeNode;
  students: StudentRecord[];
  visible: boolean;
  onSelect: (officer: ClassOfficerRecord) => void;
}) {
  return (
    <div className="relative">
      <div className="relative flex items-center">
        {node.depth > 0 && (
          <span
            aria-hidden="true"
            className="absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-0.5 bg-[#17365D]/40 flex items-center justify-end"
          >
            <span className="w-2 h-2 rounded-full bg-[#F5A31A] border border-[#17365D] translate-x-1" />
          </span>
        )}
        <OrgNodeCard
          node={node}
          students={students}
          visible={visible}
          onSelect={onSelect}
        />
      </div>

      {node.children.length > 0 && (
        <div className="mt-3 ml-4 pl-4 border-l-2 border-[#17365D]/35 space-y-3">
          {node.children.map((child) => (
            <MobileTreeBranch
              key={child.officer.id}
              node={child}
              students={students}
              visible={visible}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function OrgTree({ roots, students, onSelectOfficer }: OrgTreeProps) {
  const desktopContainerRef = useRef<HTMLDivElement | null>(null);
  const mobileContainerRef = useRef<HTMLDivElement | null>(null);
  const [edges, setEdges] = useState<EdgePath[]>([]);
  const [svgSize, setSvgSize] = useState({ width: 0, height: 0 });
  const [inView, setInView] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  const edgePairs = useMemo(() => collectEdges(roots), [roots]);

  const measureDesktopEdges = useCallback(() => {
    const container = desktopContainerRef.current;
    if (!container || container.offsetParent === null) return;
    const cRect = container.getBoundingClientRect();
    const nextEdges: EdgePath[] = [];

    for (const pair of edgePairs) {
      const parentEl = container.querySelector<HTMLElement>(
        `[data-org-node-id="${CSS.escape(pair.parentId)}"]`,
      );
      const childEl = container.querySelector<HTMLElement>(
        `[data-org-node-id="${CSS.escape(pair.childId)}"]`,
      );
      if (!parentEl || !childEl) continue;

      const pRect = parentEl.getBoundingClientRect();
      const chRect = childEl.getBoundingClientRect();

      const startX = pRect.left - cRect.left + pRect.width / 2;
      const startY = pRect.bottom - cRect.top;
      const endX = chRect.left - cRect.left + chRect.width / 2;
      const endY = chRect.top - cRect.top;
      const midY = startY + (endY - startY) * 0.5;

      const d = `M ${startX.toFixed(1)} ${startY.toFixed(1)} C ${startX.toFixed(1)} ${midY.toFixed(1)}, ${endX.toFixed(1)} ${midY.toFixed(1)}, ${endX.toFixed(1)} ${endY.toFixed(1)}`;
      const approxLen = Math.hypot(endX - startX, endY - startY) + 48;

      nextEdges.push({
        key: `${pair.parentId}->${pair.childId}`,
        d,
        len: Math.ceil(approxLen),
        startX,
        startY,
        endX,
        endY,
      });
    }

    setSvgSize({ width: Math.ceil(cRect.width), height: Math.ceil(cRect.height) });
    setEdges(nextEdges);
  }, [edgePairs]);

  useEffect(() => {
    const desktopTarget = desktopContainerRef.current;
    const mobileTarget = mobileContainerRef.current;
    if ((!desktopTarget && !mobileTarget) || inView) return;

    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.08 },
    );
    if (desktopTarget) io.observe(desktopTarget);
    if (mobileTarget) io.observe(mobileTarget);
    return () => io.disconnect();
  }, [inView]);

  useEffect(() => {
    measureDesktopEdges();
    const container = desktopContainerRef.current;
    const ro = container ? new ResizeObserver(() => measureDesktopEdges()) : null;
    if (ro && container) {
      ro.observe(container);
    }
    window.addEventListener('resize', measureDesktopEdges);

    let cancelled = false;
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      void document.fonts.ready.then(() => {
        if (!cancelled) measureDesktopEdges();
      });
    }

    const timer = window.setTimeout(measureDesktopEdges, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener('resize', measureDesktopEdges);
    };
  }, [measureDesktopEdges, roots]);

  return (
    <div>
      {/* Desktop (>= 1024px) */}
      <div
        ref={desktopContainerRef}
        className="hidden lg:block relative w-full py-2"
      >
        {svgSize.width > 0 && svgSize.height > 0 && edges.length > 0 && (
          <svg
            aria-hidden="true"
            width={svgSize.width}
            height={svgSize.height}
            viewBox={`0 0 ${svgSize.width} ${svgSize.height}`}
            className="pointer-events-none absolute inset-0 z-0"
          >
            {edges.map((edge) => (
              <g key={edge.key}>
                <path
                  d={edge.d}
                  fill="none"
                  stroke="#17365D"
                  strokeOpacity="0.45"
                  strokeWidth="2"
                  strokeLinecap="round"
                  style={{ '--ixh-line-len': `${edge.len}` } as React.CSSProperties}
                  className={`ixh-org-line ${inView ? 'is-drawn' : ''}`}
                />
                <circle
                  cx={edge.startX}
                  cy={edge.startY}
                  r="4"
                  fill="#F5A31A"
                  stroke="#17365D"
                  strokeWidth="1.5"
                />
                <circle
                  cx={edge.endX}
                  cy={edge.endY}
                  r="4"
                  fill="#F5A31A"
                  stroke="#17365D"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>
        )}

        <div className="relative z-10 flex flex-wrap justify-center gap-8">
          {roots.map((root) => (
            <DesktopTreeBranch
              key={root.officer.id}
              node={root}
              students={students}
              visible={inView}
              onSelect={onSelectOfficer}
            />
          ))}
        </div>
      </div>

      {/* Mobile (< 1024px) */}
      <div
        ref={mobileContainerRef}
        className="lg:hidden space-y-5"
      >
        {roots.map((root) => (
          <MobileTreeBranch
            key={root.officer.id}
            node={root}
            students={students}
            visible={true}
            onSelect={onSelectOfficer}
          />
        ))}
      </div>
    </div>
  );
}
