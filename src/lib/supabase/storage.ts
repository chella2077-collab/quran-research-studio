import type { User } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import {
  combineDocumentContent,
  type ResearchSection,
  type SectionColor,
  type SectionLevel,
} from '@/lib/researchSections';
import type { TashjeerData } from '@/lib/tashjeerLayout';
import type {
  HadithSearchResult,
  ResearchDocument,
  SiteTheme,
  UserProfile,
  UserSettings,
} from '@/types';

const VALID_THEMES: SiteTheme[] = [
  'parchment',
  'white',
  'cool-blue',
  'cool-green',
  'night',
];

function normalizeSiteTheme(val: unknown): SiteTheme {
  return typeof val === 'string' && VALID_THEMES.includes(val as SiteTheme)
    ? (val as SiteTheme)
    : 'parchment';
}

function decodeHtmlAttr(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#34;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

export function extractTreesFromHtml(
  docId: string,
  contentHtml: string
): TashjeerData[] {
  if (!contentHtml) return [];
  const trees: TashjeerData[] = [];
  const regex = /data-tashjeer=(?:"([^"]*)"|'([^']*)')/g;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = regex.exec(contentHtml)) !== null) {
    const rawAttr = match[1] ?? match[2] ?? '';
    if (!rawAttr) continue;
    try {
      const decoded = decodeHtmlAttr(rawAttr);
      const parsed = JSON.parse(decoded) as TashjeerData;
      if (parsed && typeof parsed === 'object' && parsed.root) {
        trees.push({
          ...parsed,
          id: parsed.id || `${docId}-tree-${idx}`,
        });
        idx++;
      }
    } catch {
      // ignore malformed block
    }
  }
  return trees;
}

export async function syncDocumentTrees(
  user: User,
  docId: string,
  contentHtml: string
): Promise<void> {
  const admin = getSupabaseAdmin();
  const trees = extractTreesFromHtml(docId, contentHtml);
  const nowIso = new Date().toISOString();

  if (trees.length > 0) {
    const rows = trees.map((t, idx) => ({
      id: t.id || `${docId}-tree-${idx}`,
      user_id: user.id,
      document_id: docId,
      title: String(t.title ?? '').slice(0, 200),
      layout: String(t.layout ?? 'vertical'),
      node_shape: String(t.nodeShape ?? 'rounded'),
      color_theme: String(t.colorTheme ?? 'olive'),
      arrow_mode: String(t.arrowMode ?? 'static'),
      tree_data: t,
      updated_at: nowIso,
    }));

    const { error: upsertErr } = await admin
      .from('research_trees')
      .upsert(rows, { onConflict: 'user_id,id' });

    if (upsertErr) {
      if (isMissingTableError(upsertErr)) return;
      throw new Error('تعذر حفظ التشجير في قاعدة البيانات.');
    }
  }

  // Delete trees that were removed from this document
  const { data: existingRows, error: listErr } = await admin
    .from('research_trees')
    .select('id')
    .eq('user_id', user.id)
    .eq('document_id', docId);

  if (listErr) {
    if (isMissingTableError(listErr)) return;
    return;
  }

  const activeIds = new Set(trees.map((t, idx) => t.id || `${docId}-tree-${idx}`));
  const staleIds = (existingRows ?? [])
    .map((r) => String(r.id))
    .filter((id) => !activeIds.has(id));

  if (staleIds.length > 0) {
    await admin
      .from('research_trees')
      .delete()
      .eq('user_id', user.id)
      .eq('document_id', docId)
      .in('id', staleIds);
  }
}

function getHtmlAttrValue(attrsStr: string, attrName: string): string {
  const re = new RegExp(
    `${attrName}=(?:"([^"]*)"|'([^']*)')`,
    'i'
  );
  const m = re.exec(attrsStr);
  if (!m) return '';
  return decodeHtmlAttr(m[1] ?? m[2] ?? '');
}

export function extractSectionsFromHtml(
  docId: string,
  contentHtml: string
): { mainHtml: string; sections: ResearchSection[] } {
  if (!contentHtml) return { mainHtml: '<p></p>', sections: [] };
  const sections: ResearchSection[] = [];
  const sectionRe = /<section\b([^>]*)>([\s\S]*?)<\/section>/gi;
  let idx = 0;

  const mainHtml = contentHtml.replace(sectionRe, (fullMatch, attrsStr: string, innerHtml: string) => {
    if (getHtmlAttrValue(attrsStr, 'data-research-section') !== 'true') {
      return fullMatch;
    }
    const rawLevel = Number(getHtmlAttrValue(attrsStr, 'data-section-level') || 0);
    const level: SectionLevel = rawLevel === 2 ? 2 : rawLevel === 1 ? 1 : 0;
    const rawColor = (getHtmlAttrValue(attrsStr, 'data-section-color') || 'default') as SectionColor;
    const customColor = getHtmlAttrValue(attrsStr, 'data-section-custom-color') || undefined;
    const id = getHtmlAttrValue(attrsStr, 'data-section-id') || `${docId}-sec-${idx}`;
    const title = getHtmlAttrValue(attrsStr, 'data-section-title') || '';
    sections.push({
      id,
      title,
      level,
      color: rawColor,
      customColor,
      contentHtml: innerHtml || '<p></p>',
    });
    idx++;
    return '';
  });

  return {
    mainHtml: mainHtml.trim() || '<p></p>',
    sections,
  };
}

export async function syncDocumentSections(
  user: User,
  docId: string,
  contentHtml: string
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { sections } = extractSectionsFromHtml(docId, contentHtml);
  const nowIso = new Date().toISOString();

  if (sections.length > 0) {
    const rows = sections.map((sec, idx) => ({
      id: sec.id,
      user_id: user.id,
      document_id: docId,
      title: String(sec.title ?? '').slice(0, 200),
      level: sec.level,
      color: String(sec.color ?? 'default'),
      custom_color: String(sec.customColor ?? ''),
      position: idx,
      content_html: sec.contentHtml || '<p></p>',
      updated_at: nowIso,
    }));

    const { error: upsertErr } = await admin
      .from('research_sections')
      .upsert(rows, { onConflict: 'user_id,id' });

    if (upsertErr) {
      if (isMissingTableError(upsertErr)) return;
      throw new Error('تعذر حفظ أقسام وفروع البحث في قاعدة البيانات.');
    }
  }

  const { data: existingRows, error: listErr } = await admin
    .from('research_sections')
    .select('id')
    .eq('user_id', user.id)
    .eq('document_id', docId);

  if (listErr) {
    if (isMissingTableError(listErr)) return;
    return;
  }

  const activeIds = new Set(sections.map((s) => s.id));
  const staleIds = (existingRows ?? [])
    .map((r) => String(r.id))
    .filter((id) => !activeIds.has(id));

  if (staleIds.length > 0) {
    await admin
      .from('research_sections')
      .delete()
      .eq('user_id', user.id)
      .eq('document_id', docId)
      .in('id', staleIds);
  }
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message && /relation .* does not exist|could not find the table/i.test(error.message))
  );
}

function getMetadataObject(user: User): Record<string, unknown> {
  return (user.user_metadata && typeof user.user_metadata === 'object'
    ? user.user_metadata
    : {}) as Record<string, unknown>;
}

export function profileFromUser(user: User): UserProfile {
  const meta = getMetadataObject(user);
  return {
    id: user.id,
    email: user.email ?? '',
    fullName:
      (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
      (user.email ? user.email.split('@')[0] : 'باحث'),
    specialty: typeof meta.specialty === 'string' ? meta.specialty : '',
    createdAt: user.created_at,
  };
}

export async function getUserProfile(user: User): Promise<UserProfile> {
  const admin = getSupabaseAdmin();
  const base = profileFromUser(user);

  const { data, error } = await admin
    .from('profiles')
    .select('full_name, specialty')
    .eq('id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      return base;
    }
    return base;
  }

  if (!data) {
    await admin.from('profiles').upsert({
      id: user.id,
      full_name: base.fullName,
      specialty: base.specialty,
    });
    return base;
  }

  return {
    ...base,
    fullName: data.full_name || base.fullName,
    specialty: data.specialty ?? base.specialty,
  };
}

export async function updateUserProfile(
  user: User,
  patch: { fullName: string; specialty: string }
): Promise<UserProfile> {
  const admin = getSupabaseAdmin();
  const fullName = patch.fullName.trim().slice(0, 80);
  const specialty = patch.specialty.trim().slice(0, 120);
  const meta = getMetadataObject(user);

  const { data: updatedAuth, error: authErr } =
    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...meta,
        full_name: fullName,
        specialty,
      },
    });
  if (authErr) {
    throw new Error('تعذر تحديث بيانات الحساب.');
  }

  const { error: dbErr } = await admin.from('profiles').upsert({
    id: user.id,
    full_name: fullName,
    specialty,
    updated_at: new Date().toISOString(),
  });

  if (dbErr && !isMissingTableError(dbErr)) {
    throw new Error('تعذر حفظ الملف الشخصي في قاعدة البيانات.');
  }

  const effectiveUser = updatedAuth.user ?? user;
  return {
    ...profileFromUser(effectiveUser),
    fullName: fullName || profileFromUser(effectiveUser).fullName,
    specialty,
  };
}

export async function listUserDocuments(user: User): Promise<ResearchDocument[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('research_documents')
    .select('id, title, content_html, created_at, updated_at')
    .eq('user_id', user.id)
    .order('updated_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      const rawDocs = meta.qrs_docs;
      if (Array.isArray(rawDocs)) {
        return (rawDocs as ResearchDocument[]).sort(
          (a, b) => b.updatedAt - a.updatedAt
        );
      }
      return [];
    }
    throw new Error('تعذر جلب الأبحاث المحفوظة.');
  }

  const rows: ResearchDocument[] = (data ?? []).map((row) => ({
    id: String(row.id),
    title: String(row.title ?? ''),
    contentHtml: String(row.content_html ?? '<p></p>'),
    createdAt: Number(row.created_at ?? Date.now()),
    updatedAt: Number(row.updated_at ?? Date.now()),
  }));

  // Migrate legacy metadata docs if relational table is empty
  if (rows.length === 0) {
    const meta = getMetadataObject(user);
    if (Array.isArray(meta.qrs_docs) && meta.qrs_docs.length > 0) {
      const legacy = meta.qrs_docs as ResearchDocument[];
      await replaceUserDocuments(user, legacy);
      return legacy;
    }
  }

  // Reconstruct structured sections (أصول وفروع) from dedicated research_sections table
  const { data: secRows, error: secErr } = await admin
    .from('research_sections')
    .select(
      'id, document_id, title, level, color, custom_color, position, content_html'
    )
    .eq('user_id', user.id)
    .order('position', { ascending: true });

  if (!secErr && Array.isArray(secRows) && secRows.length > 0) {
    const byDoc = new Map<string, ResearchSection[]>();
    for (const r of secRows) {
      const docId = String(r.document_id ?? '');
      if (!docId) continue;
      const rawLevel = Number(r.level ?? 0);
      const level: SectionLevel = rawLevel === 2 ? 2 : rawLevel === 1 ? 1 : 0;
      const list = byDoc.get(docId) ?? [];
      list.push({
        id: String(r.id),
        title: String(r.title ?? ''),
        level,
        color: String(r.color || 'default') as SectionColor,
        customColor: r.custom_color ? String(r.custom_color) : undefined,
        contentHtml: String(r.content_html ?? '<p></p>'),
      });
      byDoc.set(docId, list);
    }

    return rows.map((doc) => {
      const dbSections = byDoc.get(doc.id);
      if (!dbSections || dbSections.length === 0) return doc;
      const { mainHtml } = extractSectionsFromHtml(doc.id, doc.contentHtml);
      return {
        ...doc,
        contentHtml: combineDocumentContent(mainHtml, dbSections),
      };
    });
  }

  return rows;
}

export async function upsertUserDocument(
  user: User,
  doc: ResearchDocument
): Promise<void> {
  const admin = getSupabaseAdmin();
  const sanitized: ResearchDocument = {
    id: doc.id,
    title: doc.title.slice(0, 200),
    contentHtml: doc.contentHtml,
    createdAt: Number(doc.createdAt) || Date.now(),
    updatedAt: Number(doc.updatedAt) || Date.now(),
  };

  const { error } = await admin.from('research_documents').upsert(
    {
      id: sanitized.id,
      user_id: user.id,
      title: sanitized.title,
      content_html: sanitized.contentHtml,
      created_at: sanitized.createdAt,
      updated_at: sanitized.updatedAt,
    },
    { onConflict: 'user_id,id' }
  );

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      const existing = Array.isArray(meta.qrs_docs)
        ? (meta.qrs_docs as ResearchDocument[])
        : [];
      const next = [
        sanitized,
        ...existing.filter((d) => d.id !== sanitized.id),
      ].sort((a, b) => b.updatedAt - a.updatedAt);

      const { error: metaErr } = await admin.auth.admin.updateUserById(user.id, {
        user_metadata: { ...meta, qrs_docs: next },
      });
      if (metaErr) {
        throw new Error('تعذر حفظ البحث في حسابك.');
      }
      return;
    }
    throw new Error('تعذر حفظ البحث في قاعدة البيانات.');
  }

  await syncDocumentTrees(user, sanitized.id, sanitized.contentHtml);
  await syncDocumentSections(user, sanitized.id, sanitized.contentHtml);
}

export async function replaceUserDocuments(
  user: User,
  docs: ResearchDocument[]
): Promise<void> {
  const admin = getSupabaseAdmin();
  const payload = docs.map((d) => ({
    id: d.id,
    user_id: user.id,
    title: d.title.slice(0, 200),
    content_html: d.contentHtml,
    created_at: Number(d.createdAt) || Date.now(),
    updated_at: Number(d.updatedAt) || Date.now(),
  }));

  if (payload.length === 0) return;

  const { error } = await admin
    .from('research_documents')
    .upsert(payload, { onConflict: 'user_id,id' });

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: { ...meta, qrs_docs: docs },
      });
      return;
    }
    throw new Error('تعذر مزامنة الأبحاث.');
  }

  for (const d of docs) {
    await syncDocumentTrees(user, d.id, d.contentHtml);
    await syncDocumentSections(user, d.id, d.contentHtml);
  }
}

export async function deleteUserDocument(
  user: User,
  docId: string
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error } = await admin
    .from('research_documents')
    .delete()
    .eq('user_id', user.id)
    .eq('id', docId);

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      const existing = Array.isArray(meta.qrs_docs)
        ? (meta.qrs_docs as ResearchDocument[])
        : [];
      const next = existing.filter((d) => d.id !== docId);
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: { ...meta, qrs_docs: next },
      });
      return;
    }
    throw new Error('تعذر حذف البحث من قاعدة البيانات.');
  }
}

export async function listUserBookmarks(
  user: User
): Promise<HadithSearchResult[]> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('hadith_bookmarks')
    .select('hadith_data')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      return Array.isArray(meta.qrs_bookmarks)
        ? (meta.qrs_bookmarks as HadithSearchResult[])
        : [];
    }
    return [];
  }

  return (data ?? [])
    .map((r) => r.hadith_data as HadithSearchResult)
    .filter(Boolean);
}

export async function syncUserBookmarks(
  user: User,
  bookmarks: HadithSearchResult[]
): Promise<void> {
  const admin = getSupabaseAdmin();
  const { error: delErr } = await admin
    .from('hadith_bookmarks')
    .delete()
    .eq('user_id', user.id);

  if (delErr) {
    if (isMissingTableError(delErr)) {
      const meta = getMetadataObject(user);
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: { ...meta, qrs_bookmarks: bookmarks.slice(0, 100) },
      });
      return;
    }
    throw new Error('تعذر حفظ الأحاديث المفضلة.');
  }

  if (bookmarks.length > 0) {
    const rows = bookmarks.slice(0, 100).map((b) => ({
      user_id: user.id,
      hadith_id: b.id,
      hadith_data: b,
    }));
    const { error: insErr } = await admin
      .from('hadith_bookmarks')
      .upsert(rows, { onConflict: 'user_id,hadith_id' });
    if (insErr && !isMissingTableError(insErr)) {
      throw new Error('تعذر حفظ الأحاديث المفضلة.');
    }
  }
}

const DEFAULT_SETTINGS: UserSettings = {
  siteTheme: 'parchment',
  defaultFont: '',
  defaultTextColor: '',
  editorPreferences: {},
};

export async function getUserSettingsWithStatus(
  user: User
): Promise<{ settings: UserSettings; exists: boolean }> {
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from('user_settings')
    .select('site_theme, default_font, default_text_color, editor_preferences')
    .eq('user_id', user.id)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      const raw = meta.qrs_settings as Partial<UserSettings> | undefined;
      if (raw && typeof raw === 'object') {
        return {
          exists: true,
          settings: {
            siteTheme: normalizeSiteTheme(raw.siteTheme),
            defaultFont: typeof raw.defaultFont === 'string' ? raw.defaultFont : '',
            defaultTextColor:
              typeof raw.defaultTextColor === 'string' ? raw.defaultTextColor : '',
            editorPreferences:
              raw.editorPreferences && typeof raw.editorPreferences === 'object'
                ? raw.editorPreferences
                : {},
          },
        };
      }
      return { settings: DEFAULT_SETTINGS, exists: false };
    }
    throw new Error('تعذر جلب الإعدادات من قاعدة البيانات.');
  }

  if (!data) {
    return { settings: DEFAULT_SETTINGS, exists: false };
  }

  return {
    exists: true,
    settings: {
      siteTheme: normalizeSiteTheme(data.site_theme),
      defaultFont: String(data.default_font ?? ''),
      defaultTextColor: String(data.default_text_color ?? ''),
      editorPreferences:
        data.editor_preferences && typeof data.editor_preferences === 'object'
          ? (data.editor_preferences as Record<string, unknown>)
          : {},
    },
  };
}

export async function getUserSettings(user: User): Promise<UserSettings> {
  const { settings } = await getUserSettingsWithStatus(user);
  return settings;
}

export async function upsertUserSettings(
  user: User,
  patch: Partial<UserSettings>
): Promise<UserSettings> {
  const admin = getSupabaseAdmin();
  let current = DEFAULT_SETTINGS;
  try {
    current = await getUserSettings(user);
  } catch {
    current = DEFAULT_SETTINGS;
  }

  const next: UserSettings = {
    siteTheme:
      patch.siteTheme !== undefined
        ? normalizeSiteTheme(patch.siteTheme)
        : current.siteTheme,
    defaultFont:
      patch.defaultFont !== undefined
        ? String(patch.defaultFont).slice(0, 120)
        : current.defaultFont,
    defaultTextColor:
      patch.defaultTextColor !== undefined
        ? String(patch.defaultTextColor).slice(0, 40)
        : current.defaultTextColor,
    editorPreferences:
      patch.editorPreferences !== undefined &&
      typeof patch.editorPreferences === 'object'
        ? patch.editorPreferences
        : current.editorPreferences ?? {},
  };

  const { error } = await admin.from('user_settings').upsert(
    {
      user_id: user.id,
      site_theme: next.siteTheme,
      default_font: next.defaultFont,
      default_text_color: next.defaultTextColor,
      editor_preferences: next.editorPreferences ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    if (isMissingTableError(error)) {
      const meta = getMetadataObject(user);
      const { error: metaErr } = await admin.auth.admin.updateUserById(user.id, {
        user_metadata: { ...meta, qrs_settings: next },
      });
      if (metaErr) {
        throw new Error('تعذر حفظ الإعدادات.');
      }
      return next;
    }
    throw new Error('تعذر حفظ الإعدادات في قاعدة البيانات.');
  }

  return next;
}
