import type { ReactNode } from "react";
import { Navigate, useParams } from "react-router";
import { Stack } from "@mantine/core";
import { ShieldCheckIcon, UserIcon } from "@phosphor-icons/react";

import { PasswordChangeForm, ProfileForm } from "@/features/profile-manage";

import { useSessionUser } from "@/entities/session";

import { PROFILE_SECTIONS, type ProfileSection, profilePath } from "@/shared/config/routes.ts";
import { useDocumentTitle } from "@/shared/lib";
import { SectionCard, SectionLayout } from "@/shared/ui/section-layout";

import { ProfileHeader } from "./profile-header.tsx";

const SECTIONS: Record<ProfileSection, { label: string; icon: ReactNode }> = {
  details: { label: "Shaxsiy ma'lumotlar", icon: <UserIcon /> },
  security: { label: "Xavfsizlik", icon: <ShieldCheckIcon /> }
};

/** `/profile/:section`: my account, one section at a time. */
export function ProfilePage() {
  const { section: param } = useParams();
  const user = useSessionUser();
  const section = PROFILE_SECTIONS.find((value) => value === param);
  useDocumentTitle(section ? SECTIONS[section].label : "Profil");

  if (!section) return <Navigate to={profilePath()} replace />;

  return (
    <Stack gap="lg">
      <ProfileHeader user={user} />
      <SectionLayout
        label="Profil bo'limlari"
        active={section}
        items={PROFILE_SECTIONS.map((value) => ({ value, ...SECTIONS[value], to: profilePath(value) }))}
      >
        {section === "details" && (
          <SectionCard title="Shaxsiy ma'lumotlar" description="Ismingiz va pochtangiz boshqalarga shunday ko'rinadi">
            <ProfileForm />
          </SectionCard>
        )}
        {section === "security" && (
          <SectionCard title="Parol" description="Muntazam yangilab turing; boshqa tizimlardagi parolni takrorlamang">
            <PasswordChangeForm />
          </SectionCard>
        )}
      </SectionLayout>
    </Stack>
  );
}
