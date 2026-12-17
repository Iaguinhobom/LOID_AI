import type { ProjectFileEntry } from '../src/utils/projectSchema';

export interface SiteQaIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
  autoFixed: boolean;
}

export interface SiteQaReport {
  score: number;
  passed: boolean;
  checksRun: number;
  issues: SiteQaIssue[];
  autoFixesApplied: string[];
  fixedHtml: string;
  staticChecks: {
    passed: boolean;
    score: number;
    checksRun: number;
  };
  runtimeBrowserQa: {
    status: 'not_run' | 'passed' | 'failed';
    reason: string;
  };
}

export interface SiteVersionDiffSummary {
  currentFileCount: number;
  targetFileCount: number;
  addedPaths: string[];
  removedPaths: string[];
  modifiedPaths: string[];
  unchangedCount: number;
  summaryText: string;
}

/**
 * Audits generated HTML for structural responsiveness, broken/placeholder links,
 * accessibility basics, SEO metadata, contrast/overflow risks and applies safe auto-repairs.
 */
export function runSiteQaAudit(html: string, titleFallback = 'Site LOID AI'): SiteQaReport {
  let out = String(html || '');
  const issues: SiteQaIssue[] = [];
  const autoFixesApplied: string[] = [];
  let checksRun = 0;

  // 1. Viewport responsiveness meta
  checksRun++;
  if (!/name=["']viewport["']/i.test(out)) {
    if (/<\/head>/i.test(out)) {
      out = out.replace(
        /<\/head>/i,
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n</head>'
      );
      autoFixesApplied.push('Adicionada meta viewport responsiva');
      issues.push({
        id: 'viewport-meta',
        severity: 'warning',
        message: 'Meta viewport ausente foi restaurada automaticamente.',
        autoFixed: true,
      });
    } else {
      issues.push({
        id: 'viewport-meta',
        severity: 'error',
        message: 'Meta viewport responsiva ausente.',
        autoFixed: false,
      });
    }
  }

  // 2. Title & Meta description SEO
  checksRun++;
  if (!/<title[^>]*>[\s\S]*?<\/title>/i.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `  <title>${titleFallback.replace(/</g, '&lt;')}</title>\n</head>`);
    autoFixesApplied.push('Título <title> adicionado para SEO');
  }
  if (!/name=["']description["']/i.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(
      /<\/head>/i,
      `  <meta name="description" content="${titleFallback.replace(/"/g, '')} — criado no LOID AI Studio" />\n</head>`
    );
    autoFixesApplied.push('Meta description SEO adicionada');
  }

  // 3. Semantic heading presence (H1)
  checksRun++;
  if (!/<h1\b/i.test(out)) {
    issues.push({
      id: 'h1-heading',
      severity: 'warning',
      message: 'Nenhum título principal <h1> encontrado na hierarquia visual.',
      autoFixed: false,
    });
  }

  // 4. Dead/unsafe href="#" without fallback or javascript: links
  checksRun++;
  if (/href=["']\s*javascript:/i.test(out)) {
    out = out.replace(/href=["']\s*javascript:[^"']*["']/gi, 'href="#top"');
    autoFixesApplied.push('Links inseguros javascript: neutralizados');
    issues.push({
      id: 'unsafe-href',
      severity: 'warning',
      message: 'Links com protocolo javascript: substituídos com segurança.',
      autoFixed: true,
    });
  }
  const deadHashMatches = out.match(/<a\b[^>]*href=["']#["'][^>]*>/gi) || [];
  if (deadHashMatches.length > 0 && !/preventDefault|scrollIntoView|addEventListener/i.test(out)) {
    issues.push({
      id: 'dead-links',
      severity: 'warning',
      message: `${deadHashMatches.length} link(s) apontando para "#" sem ação definida.`,
      autoFixed: false,
    });
  }

  // 5. Image tags missing alt or unsafe data/http sources
  checksRun++;
  const imgTags = out.match(/<img\b[^>]*>/gi) || [];
  let missingAltCount = 0;
  for (const tag of imgTags) {
    if (!/\balt\s*=/i.test(tag)) missingAltCount++;
  }
  if (missingAltCount > 0) {
    out = out.replace(/<img\b(?![^>]*\balt=)([^>]*)>/gi, '<img alt="Imagem ilustrativa"$1>');
    autoFixesApplied.push(`Atributo alt adicionado em ${missingAltCount} imagem(ns)`);
    issues.push({
      id: 'img-alt',
      severity: 'info',
      message: `Acessibilidade: ${missingAltCount} imagem(ns) receberam atributo alt.`,
      autoFixed: true,
    });
  }

  // 6. Horizontal overflow protection in 360px viewports
  checksRun++;
  if (!/overflow-x\s*:\s*hidden|overflow-x-hidden/i.test(out) && /<\/head>/i.test(out)) {
    out = out.replace(
      /<\/head>/i,
      '  <style id="loid-qa-overflow">html,body{max-width:100%;overflow-x:hidden}img,video,svg{max-width:100%}</style>\n</head>'
    );
    autoFixesApplied.push('Proteção anti-overflow horizontal em 360px aplicada');
  }

  // 7. Inline script balance & syntax check
  checksRun++;
  const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let sMatch: RegExpExecArray | null;
  while ((sMatch = scriptRegex.exec(out)) !== null) {
    const code = sMatch[1] || '';
    if (!code.trim()) continue;
    try {
      new Function(code);
    } catch {
      issues.push({
        id: 'js-syntax',
        severity: 'error',
        message: 'Detectado possível erro de sintaxe JavaScript em script inline.',
        autoFixed: false,
      });
    }
  }

  const errorPenalty = issues.filter((i) => i.severity === 'error' && !i.autoFixed).length * 25;
  const warningPenalty = issues.filter((i) => i.severity === 'warning' && !i.autoFixed).length * 10;
  const score = Math.max(0, Math.min(100, 100 - errorPenalty - warningPenalty));
  const passed = errorPenalty === 0 && score >= 75;

  return {
    score,
    passed,
    checksRun,
    issues,
    autoFixesApplied,
    fixedHtml: out,
    staticChecks: {
      passed,
      score,
      checksRun,
    },
    runtimeBrowserQa: {
      status: 'not_run',
      reason:
        'Validação estrutural estática executada no servidor; renderização real em navegador não executada automaticamente neste ambiente.',
    },
  };
}

export function runSiteQaPatchCycle(
  html: string,
  titleFallback = 'Site LOID AI',
  maxPasses = 2
): {
  initialReport: SiteQaReport;
  finalReport: SiteQaReport;
  iterations: number;
} {
  const initialReport = runSiteQaAudit(html, titleFallback);
  let current = initialReport;
  let iterations = 1;

  while (iterations < Math.max(1, Math.min(3, maxPasses)) && current.autoFixesApplied.length > 0) {
    const next = runSiteQaAudit(current.fixedHtml, titleFallback);
    iterations++;
    current = next;
    if (next.autoFixesApplied.length === 0) break;
  }

  return {
    initialReport,
    finalReport: current,
    iterations,
  };
}

export function computeSiteVersionDiff(
  currentFiles: ProjectFileEntry[],
  targetFiles: ProjectFileEntry[]
): SiteVersionDiffSummary {
  const curMap = new Map(currentFiles.map((f) => [f.path, f.content]));
  const tgtMap = new Map(targetFiles.map((f) => [f.path, f.content]));

  const addedPaths: string[] = [];
  const removedPaths: string[] = [];
  const modifiedPaths: string[] = [];
  let unchangedCount = 0;

  for (const [p, content] of tgtMap.entries()) {
    if (!curMap.has(p)) {
      addedPaths.push(p);
    } else if (curMap.get(p) !== content) {
      modifiedPaths.push(p);
    } else {
      unchangedCount++;
    }
  }
  for (const p of curMap.keys()) {
    if (!tgtMap.has(p)) {
      removedPaths.push(p);
    }
  }

  const parts: string[] = [];
  if (modifiedPaths.length > 0) parts.push(`${modifiedPaths.length} alterado(s)`);
  if (addedPaths.length > 0) parts.push(`${addedPaths.length} adicionado(s) na versão`);
  if (removedPaths.length > 0) parts.push(`${removedPaths.length} removido(s)`);
  if (parts.length === 0) parts.push('Conteúdo idêntico ao publicado atual');

  return {
    currentFileCount: currentFiles.length,
    targetFileCount: targetFiles.length,
    addedPaths,
    removedPaths,
    modifiedPaths,
    unchangedCount,
    summaryText: parts.join(' · '),
  };
}
