import type { ReactNode } from 'react';

export const PageHeader = ({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  children?: ReactNode;
}) => (
  <header className="flex flex-wrap items-end gap-4">
    <div className="mr-auto flex flex-col gap-1">
      <h1 className="text-2xl leading-7.5 font-[650] tracking-[-0.02em]">
        {title}
      </h1>
      <div className="flex items-center gap-2.5 text-[13px]">{subtitle}</div>
    </div>
    {children && (
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    )}
  </header>
);
