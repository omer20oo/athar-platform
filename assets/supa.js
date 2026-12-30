// عميل Supabase المشترك + دوال مساعدة
// يتطلب تحميل مكتبة supabase-js و config.js قبله.
const sb = window.supabase.createClient(window.ATHAR.SUPABASE_URL, window.ATHAR.SUPABASE_ANON_KEY);
window.sb = sb;

window.Athar = {
  // ----- الحسابات -----
  async signUp(email, password, fullName) {
    const { data, error } = await sb.auth.signUp({
      email, password, options: { data: { full_name: fullName } }
    });
    if (error) throw error;
    return data;
  },
  async signIn(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await Athar.log('login', 'تسجيل دخول');
    return data;
  },
  async signOut() { await sb.auth.signOut(); },
  async sendPasswordReset(email, redirectTo) {
    const { error } = await sb.auth.resetPasswordForEmail(email, redirectTo ? { redirectTo } : undefined);
    if (error) throw error;
  },
  async updatePassword(newPassword) {
    const { error } = await sb.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },
  async session() { return (await sb.auth.getSession()).data.session; },
  async myProfile() {
    // getSession() يقرأ الجلسة المحفوظة محلياً (ويجدّدها عند اللزوم) بلا طلب شبكة يفشل
    // بعد انتهاء صلاحية التوكن — بعكس getUser() الذي كان يُرجِع null فيسبّب تسجيل خروج خاطئ عند العودة.
    const { data: s } = await sb.auth.getSession();
    const u = s.session && s.session.user;
    if (!u) return null;
    const { data, error } = await sb.from('profiles').select('*, offices(*)').eq('id', u.id).single();
    if (error) return null;
    return data;
  },
  // ----- المكاتب -----
  async offices() {
    const { data } = await sb.from('offices').select('*').order('sort');
    return data || [];
  },
  // ----- المنشورات -----
  async publishedPosts(limit = 20) {
    const { data } = await sb.from('posts')
      .select('*, offices(name_ar,color,slug)')
      .eq('published', true)
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false }).limit(limit);
    return data || [];
  },
  // خبر واحد منشور (لصفحة قراءة الخبر الكامل) — متاح للزوّار عبر RLS
  async post(id) {
    if (!id) return null;
    const { data } = await sb.from('posts')
      .select('*, offices(name_ar,name_en,slug,color,tagline,tagline_en)')
      .eq('id', id).eq('published', true).maybeSingle();
    return data || null;
  },
  async officePosts(officeId) {
    if (!officeId) return [];
    const { data } = await sb.from('posts').select('*').eq('office_id', officeId)
      .order('created_at', { ascending: false });
    return data || [];
  },
  // كل المنشورات عبر كل المكاتب (للأدمن فقط — RLS يسمح للأدمن برؤية الجميع)
  async allPosts() {
    const { data } = await sb.from('posts').select('*, offices(name_ar,color,slug)')
      .order('created_at', { ascending: false });
    return data || [];
  },
  async createPost(p) {
    const { data, error } = await sb.from('posts').insert(p).select().single();
    if (error) throw error; return data;
  },
  async deletePost(id) {
    const { error } = await sb.from('posts').delete().eq('id', id);
    if (error) throw error;
  },
  async setPublished(id, val) {
    const { error } = await sb.from('posts').update({ published: val }).eq('id', id);
    if (error) throw error;
  },
  async setFeatured(id, val) {
    const { error } = await sb.from('posts').update({ featured: val }).eq('id', id);
    if (error) throw error;
  },
  // ----- الفريق -----
  async teamOf(officeId) {
    const { data } = await sb.from('profiles').select('*').eq('office_id', officeId).eq('is_active', true);
    return data || [];
  },
  // ----- المنتدى -----
  async threads() {
    const { data } = await sb.from('threads').select('*, profiles(full_name), thread_replies(count)')
      .order('created_at', { ascending: false });
    return data || [];
  },
  async thread(id) {
    const { data } = await sb.from('threads').select('*, profiles(full_name)').eq('id', id).single();
    return data;
  },
  async createThread(t) {
    const { data, error } = await sb.from('threads').insert(t).select().single();
    if (error) throw error; return data;
  },
  async replies(threadId) {
    const { data } = await sb.from('thread_replies').select('*, profiles(full_name)')
      .eq('thread_id', threadId).order('created_at', { ascending: true });
    return data || [];
  },
  async addReply(r) {
    const { error } = await sb.from('thread_replies').insert(r);
    if (error) throw error;
  },
  // ----- المحادثات -----
  async channels() { const { data } = await sb.from('channels').select('*').order('created_at'); return data || []; },
  async messages(channelId) {
    const { data } = await sb.from('messages').select('*, profiles(full_name)')
      .eq('channel_id', channelId).order('created_at').limit(100);
    return data || [];
  },
  async sendMessage(channelId, authorId, body, audioPath, audioDur) {
    const row = { channel_id: channelId, author_id: authorId, body: body || '' };
    if (audioPath) { row.audio_url = audioPath; row.audio_dur = audioDur || null; }
    const { error } = await sb.from('messages').insert(row);
    if (error) throw error;
  },
  // ----- رسائل صوتية (مخزّن خاص + رابط موقّع) -----
  async uploadVoice(blob) {
    const type = blob.type || 'audio/webm';
    const ext = /mp4|m4a|aac/.test(type) ? 'm4a' : /ogg/.test(type) ? 'ogg' : /mpeg|mp3/.test(type) ? 'mp3' : /wav/.test(type) ? 'wav' : /3gpp/.test(type) ? '3gp' : 'webm';
    const path = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const up = await sb.storage.from('voice').upload(path, blob, { contentType: type });
    if (up.error) throw up.error;
    return path;
  },
  async voiceUrls(paths) {
    const out = {};
    const list = (paths || []).filter(Boolean);
    if (!list.length) return out;
    const { data, error } = await sb.storage.from('voice').createSignedUrls(list, 3600);
    if (error) { console.warn('voiceUrls', error); return out; }
    (data || []).forEach(d => { if (d && d.path && d.signedUrl) out[d.path] = d.signedUrl; });
    return out;
  },
  async voiceUrl(path) {
    const { data, error } = await sb.storage.from('voice').createSignedUrl(path, 3600);
    if (error) throw error; return data.signedUrl;
  },
  subscribeMessages(channelId, cb) {
    return sb.channel('msg-' + channelId)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: 'channel_id=eq.' + channelId },
        payload => cb(payload.new))
      .subscribe();
  },
  async createChannel(name) {
    const { data, error } = await sb.from('channels').insert({ name }).select().single();
    if (error) throw error;
    return data;
  },
  // ----- الملفات -----
  async officeFiles() {
    const { data } = await sb.from('files').select('*, offices(name_ar,color)').order('created_at', { ascending: false });
    return data || [];
  },
  // ملفات عامة لمكتب معيّن — للتنزيل من الموقع العام (الزوّار)
  async publicFiles(officeId) {
    const { data } = await sb.from('files').select('*').eq('office_id', officeId).eq('is_public', true)
      .order('created_at', { ascending: false });
    return data || [];
  },
  async uploadFile(file, officeId, uploaderId, title, isPublic = false) {
    const bucket = isPublic ? 'docs' : 'files';   // عام → مخزّن docs العام ورابط دائم؛ خاص → مخزّن files برابط موقّع
    // مفتاح التخزين لازم يكون ASCII فقط — نستعمل اسم آمن ونحتفظ بالاسم الأصلي (قد يكون عربياً) في العنوان بقاعدة البيانات
    const ext = ((file.name || '').match(/\.([a-zA-Z0-9]{1,8})$/) || [])[1] || 'bin';
    const rand = Math.random().toString(36).slice(2, 8);
    const path = `${officeId || 'org'}/${Date.now()}_${rand}.${ext}`;
    const up = await sb.storage.from(bucket).upload(path, file, { contentType: file.type || undefined });
    if (up.error) throw up.error;
    const public_url = isPublic ? sb.storage.from('docs').getPublicUrl(path).data.publicUrl : null;
    const { error } = await sb.from('files').insert({
      office_id: officeId, uploader_id: uploaderId, title: title || file.name, path, size_bytes: file.size,
      is_public: isPublic, public_url
    });
    if (error) throw error;
    return path;
  },
  async deleteFile(id, path, isPublic) {
    // احذف صفّ قاعدة البيانات أولاً (يمرّ عبر RLS)؛ لا تلمس التخزين إلا إذا حُذف صفّ فعلاً
    const { data, error } = await sb.from('files').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error('غير مسموح بحذف هذا الملف.');
    await sb.storage.from(isPublic ? 'docs' : 'files').remove([path]);
  },
  async fileUrl(path) {
    const { data, error } = await sb.storage.from('files').createSignedUrl(path, 3600);
    if (error) throw error;
    return data.signedUrl;   // رابط موقّع مؤقّت (ساعة) — لا وصول عام للملفات
  },
  // ----- السوشيال -----
  async socialLinks() { const { data } = await sb.from('social_links').select('*').order('sort'); return data || []; },
  // ----- المهام -----
  async tasks(officeId) {
    let q = sb.from('tasks')
      .select('*, assignee:profiles!tasks_assignee_id_fkey(full_name), creator:profiles!tasks_created_by_fkey(full_name), offices(name_ar)')
      .order('created_at', { ascending: false });
    if (officeId) q = q.eq('office_id', officeId);
    const { data } = await q;
    return data || [];
  },
  async createTask(p) {
    const u = (await sb.auth.getUser()).data.user;
    const { data, error } = await sb.from('tasks').insert({ ...p, created_by: u.id }).select('id').single();
    if (error) throw error;
    return data;
  },
  async updateTask(id, patch) {
    const { error } = await sb.from('tasks').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  async deleteTask(id) {
    const { data, error } = await sb.from('tasks').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error('غير مسموح بحذف هذه المهمة.');
  },
  // ----- بحث عام (RLS يحصر النتائج تلقائياً) -----
  async search(q) {
    const like = '%' + q + '%';
    const [posts, meetings, threads, files, members, news] = await Promise.all([
      sb.from('posts').select('id,title, offices(name_ar)').ilike('title', like).limit(8),
      sb.from('meetings').select('id,title,starts_at').ilike('title', like).limit(8),
      sb.from('threads').select('id,title').ilike('title', like).limit(8),
      sb.from('files').select('id,title').ilike('title', like).limit(8),
      sb.from('profiles').select('id,full_name, offices(name_ar)').eq('is_active', true).ilike('full_name', like).limit(8),
      sb.from('sudan_news').select('id,headline,source_name,source_url').ilike('headline', like).limit(8)
    ]);
    return { posts: posts.data || [], meetings: meetings.data || [], threads: threads.data || [], files: files.data || [], members: members.data || [], news: news.data || [] };
  },
  async refreshNews() {
    const { data, error } = await sb.rpc('admin_refresh_news');
    if (error) throw error;
    return data;
  },
  // ----- دليل الأعضاء (RLS يستبعد المخفي تلقائياً) -----
  async directory() {
    const { data } = await sb.from('profiles')
      .select('id,full_name,office_id,role_title,bio,avatar_url,app_role, offices(name_ar,color)')
      .eq('is_active', true).order('full_name');
    return data || [];
  },
  // ----- ملفي الشخصي (الحقول الحساسة محميّة بـ trigger) -----
  async updateMyProfile(p) {
    const u = (await sb.auth.getUser()).data.user;
    const patch = {};
    ['full_name', 'role_title', 'bio', 'avatar_url'].forEach(k => { if (k in p) patch[k] = p[k]; });
    const { error } = await sb.from('profiles').update(patch).eq('id', u.id);
    if (error) throw error;
  },
  // ----- أخبار السودان (تغذية ذكاء اصطناعي + تحرير الأدمن) -----
  async sudanNews(limit = 40) {
    const { data } = await sb.from('sudan_news').select('*')
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(limit);
    return data || [];
  },
  async publicSudanNews(limit = 40) {
    const { data } = await sb.rpc('public_sudan_news', { p_limit: limit });
    return data || [];
  },
  async addNews(p) {
    const u = (await sb.auth.getUser()).data.user;
    const { data, error } = await sb.from('sudan_news').insert({ ...p, is_ai: false, created_by: u.id }).select('id').single();
    if (error) throw error;
    return data;
  },
  async updateNews(id, patch) {
    const { error } = await sb.from('sudan_news').update(patch).eq('id', id);
    if (error) throw error;
  },
  async deleteNews(id) {
    const { data, error } = await sb.from('sudan_news').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error('غير مسموح.');
  },
  // ----- الإشعارات الداخلية -----
  async notifications(limit = 30) {
    const { data } = await sb.from('notifications').select('*')
      .order('created_at', { ascending: false }).limit(limit);
    return data || [];
  },
  async unreadCount() {
    const { count } = await sb.from('notifications').select('*', { count: 'exact', head: true }).eq('is_read', false);
    return count || 0;
  },
  async markRead(id) { await sb.from('notifications').update({ is_read: true }).eq('id', id); },
  async markAllRead() { await sb.from('notifications').update({ is_read: true }).eq('is_read', false); },
  subscribeNotifications(userId, cb) {
    return sb.channel('notif:' + userId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + userId }, payload => cb(payload.new))
      .subscribe();
  },
  // ----- الاجتماعات -----
  async meetings() {
    const { data } = await sb.from('meetings')
      .select('*, offices(name_ar,name_en,slug,color), host:profiles!meetings_host_id_fkey(full_name)')
      .order('starts_at', { ascending: true });
    return data || [];
  },
  async createMeeting(p) {
    const u = (await sb.auth.getUser()).data.user;
    const { data, error } = await sb.from('meetings').insert({ ...p, host_id: u.id }).select('id').single();
    if (error) throw error;
    return data;
  },
  async deleteMeeting(id) {
    const { data, error } = await sb.from('meetings').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data || !data.length) throw new Error('غير مسموح بحذف هذا الاجتماع.');
  },
  async meetingRsvps(meetingId) {
    const { data } = await sb.from('meeting_rsvps').select('user_id,status').eq('meeting_id', meetingId);
    return data || [];
  },
  async allRsvps() {
    const { data } = await sb.from('meeting_rsvps').select('meeting_id,user_id,status');
    return data || [];
  },
  async setRsvp(meetingId, status) {
    const u = (await sb.auth.getUser()).data.user;
    if (!u) return;
    const { error } = await sb.from('meeting_rsvps').upsert({ meeting_id: meetingId, user_id: u.id, status }, { onConflict: 'meeting_id,user_id' });
    if (error) throw error;
  },
  async meetingMessages(meetingId) {
    const { data } = await sb.from('meeting_messages')
      .select('*, author:profiles(full_name)').eq('meeting_id', meetingId).order('created_at');
    return data || [];
  },
  async sendMeetingMessage(meetingId, body) {
    const u = (await sb.auth.getUser()).data.user;
    const { error } = await sb.from('meeting_messages').insert({ meeting_id: meetingId, author_id: u.id, body });
    if (error) throw error;
  },
  subscribeMeetingRoom(meetingId, cb) {
    return sb.channel('mroom:' + meetingId)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'meeting_messages', filter: 'meeting_id=eq.' + meetingId }, payload => cb(payload.new))
      .subscribe();
  },
  // ----- السجل الأمني -----
  async log(action, detail, status = 'ok') {
    const u = (await sb.auth.getUser()).data.user;
    if (!u) return;
    await sb.from('audit_log').insert({ user_id: u.id, action, detail, status });
  },
  async auditLog(limit = 30) {
    const { data } = await sb.from('audit_log').select('*, profiles(full_name)')
      .order('created_at', { ascending: false }).limit(limit);
    return data || [];
  },
  // ----- طلبات الانضمام -----
  async submitJoin(payload) {
    const { error } = await sb.from('join_requests').insert(payload);
    if (error) throw error;
  },
  async joinRequests(status) {
    let q = sb.from('join_requests').select('*, offices(name_ar,color)').order('created_at', { ascending: false });
    if (status) q = q.eq('status', status);
    const { data } = await q;
    return data || [];
  },
  async reviewJoin(id, status) {
    const u = (await sb.auth.getUser()).data.user;
    const { error } = await sb.from('join_requests')
      .update({ status, reviewed_by: u ? u.id : null, reviewed_at: new Date().toISOString() }).eq('id', id);
    if (error) throw error;
  },
  // ----- ضغط الصور قبل الرفع (توفير مساحة التخزين) -----
  async compressImage(file, maxDim = 1600, quality = 0.82) {
    if (!file || !file.type || !file.type.startsWith('image/') || file.type === 'image/gif') return file;
    try {
      const img = await createImageBitmap(file);
      let w = img.width, h = img.height;
      if (Math.max(w, h) > maxDim) { const s = maxDim / Math.max(w, h); w = Math.round(w * s); h = Math.round(h * s); }
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(img, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, 'image/webp', quality));
      if (!blob || blob.size >= file.size) return file; // لا نحفظ إلا إذا صغّرنا فعلاً
      return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.webp', { type: 'image/webp' });
    } catch (e) { return file; }
  },
  // ----- رفع صورة (غلاف منشور / ملف شخصي) -----
  async uploadImage(file, bucket = 'covers') {
    file = await Athar.compressImage(file);
    const ext = ((file.name || '').match(/\.([a-zA-Z0-9]{1,8})$/) || [])[1] || 'jpg';
    const path = `${Date.now()}_${Math.random().toString(36).slice(2,8)}.${ext}`;
    const up = await sb.storage.from(bucket).upload(path, file, { contentType: file.type });
    if (up.error) throw up.error;
    return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  },
  // ----- رسائل التواصل (نموذج عام → يقرأها الأدمن) -----
  async submitContact(payload) {
    const { error } = await sb.from('contact_messages').insert(payload);
    if (error) throw error;
  },
  async contactMessages(status) {
    let q = sb.from('contact_messages').select('*, offices(name_ar,color)').order('created_at', { ascending: false });
    if (status) q = q.eq('status', status);
    const { data } = await q;
    return data || [];
  },
  async reviewContact(id, status) {
    const { error } = await sb.from('contact_messages').update({ status }).eq('id', id);
    if (error) throw error;
  },
  // ----- الدعم الفني / تذاكر الدعم -----
  async amHiddenAdmin() {
    try { const { data } = await sb.rpc('am_i_hidden_admin'); return !!data; } catch (_) { return false; }
  },
  async submitVisitorTicket(p) {                      // عام (زائر) — بدون حساب
    const { error } = await sb.from('support_tickets').insert({
      source: 'visitor', reporter_id: null,
      reporter_name: p.name || null, reporter_email: p.email || null,
      subject: p.subject || null, body: p.body, page_url: p.page_url || null
    });
    if (error) throw error;
  },
  async openTicket(p) {                               // موظف
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('انتهت الجلسة، يرجى تسجيل الدخول مجدداً');
    const { error } = await sb.from('support_tickets').insert({
      source: 'staff', reporter_id: user.id,
      reporter_name: p.name || null, subject: p.subject || null, body: p.body, page_url: p.page_url || null
    });
    if (error) throw error;
  },
  async tickets(status) {                             // RLS: الموظف يرى تذاكره، الأدمن الخفي يرى الكل
    let q = sb.from('support_tickets').select('*').order('created_at', { ascending: false });
    if (status) q = q.eq('status', status);
    const { data } = await q;
    return data || [];
  },
  async openTicketsCount() {
    const { count } = await sb.from('support_tickets').select('id', { count: 'exact', head: true }).neq('status', 'resolved');
    return count || 0;
  },
  async ticketReplies(ticketId) {
    const { data } = await sb.from('support_replies').select('*, profiles(full_name)')
      .eq('ticket_id', ticketId).order('created_at', { ascending: true });
    return data || [];
  },
  async replyTicket(ticketId, body, fromSupport) {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) throw new Error('انتهت الجلسة، يرجى تسجيل الدخول مجدداً');
    const { error } = await sb.from('support_replies').insert({ ticket_id: ticketId, author_id: user.id, from_support: !!fromSupport, body });
    if (error) throw error;
  },
  async setTicketStatus(id, status) {
    const patch = { status };
    if (status === 'resolved') patch.resolved_at = new Date().toISOString();
    const { error } = await sb.from('support_tickets').update(patch).eq('id', id);
    if (error) throw error;
  }
};
