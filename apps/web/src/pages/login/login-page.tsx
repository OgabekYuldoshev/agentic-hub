import { LoginForm } from "@/features/auth";

import { useDocumentTitle } from "@/shared/lib";
import { AuthCard } from "@/shared/ui/auth-card";
import { LogoMark } from "@/shared/ui/logo";

export function LoginPage() {
  useDocumentTitle("Kirish");
  return (
    <AuthCard
      mark={<LogoMark size={56} />}
      title="Tizimga kirish"
      description="Davom etish uchun elektron pochta va parolingizni kiriting"
    >
      <LoginForm />
    </AuthCard>
  );
}
