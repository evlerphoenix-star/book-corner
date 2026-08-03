import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

export async function requireAdmin() {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect('/admin/login?error=session-required');
  }

  const { data: administrator, error: adminError } = await supabase
    .from('admin_users')
    .select('display_name')
    .eq('user_id', user.id)
    .maybeSingle();

  if (adminError || !administrator) {
    redirect('/admin/login?error=not-authorised');
  }

  return { supabase, user, administrator };
}
