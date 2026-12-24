import type { Metadata } from 'next';
import AuthForm from '../components/AuthForm';

export const metadata: Metadata = { title: 'Sign in · TriNexus AI' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthForm mode="login" next={next} />;
}
