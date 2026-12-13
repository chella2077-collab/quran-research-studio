import type { User } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/supabase/server';
import type { HadithSearchResult, ResearchDocument, UserProfile } from '@/types';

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
