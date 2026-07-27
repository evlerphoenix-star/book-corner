'use server';

import { redirect } from 'next/navigation';

import { createClient } from '@/lib/supabase/server';

function loginError(code: string): never {
  redirect(`/admin/login?error=${encodeURIComponent(code)}`);
}

export async function login(formData: FormData) {
  const email = String(formData.get('email') ?? '')
    .trim()
    .toLowerCase();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    loginError('missing-details');
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    loginError('invalid-login');
  }

  const { data: administrator, error: adminError } = await supabase
    .from('admin_users')
    .select('user_id')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (adminError || !administrator) {
    await supabase.auth.signOut();
    loginError('not-authorised');
  }

  redirect('/admin');
}
