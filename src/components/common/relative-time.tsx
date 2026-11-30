import { formatDistanceToNowStrict } from "date-fns";

import { cn } from "@/lib/utils";

type Props = {
  /** ISO date string. */
  date: string;
  prefix?: string;
  className?: string;
};

/** "3 days ago", with the exact date in the native tooltip. */
export function RelativeTime({ date, prefix, className }: Props) {
  const value = new Date(date);

  return (
    <time dateTime={date} title={value.toLocaleString()} className={cn("tabular-nums", className)}>
      {prefix && `${prefix} `}
      {formatDistanceToNowStrict(value, { addSuffix: true })}
    </time>
  );
}
