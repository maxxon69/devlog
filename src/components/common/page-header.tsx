type Props = {
  title: string;
  description?: string;
  /** Right-aligned actions. */
  children?: React.ReactNode;
};

export function PageHeader({ title, description, children }: Props) {
  return (
    <header className="mb-6 flex items-end justify-between gap-4 border-b pb-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {children}
    </header>
  );
}
