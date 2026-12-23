import { ChevronsUpDown } from "lucide-react";
import { Field } from "@groot/ui/form";
import { SearchSelect } from "@groot/ui/search-select";
import { Text } from "@groot/ui/typography";
import { useGithubRepositories } from "./useGithub";

export function GithubRepositorySelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const repositories = useGithubRepositories();
  const currentUnavailable =
    Boolean(value) &&
    !repositories.isPending &&
    !repositories.data?.some((repository) => repository.fullName === value);
  const unavailableLabel = `${value} (not accessible)`;

  return (
    <Field
      label="GitHub repo"
      htmlFor={id}
      hint={
        currentUnavailable
          ? "This repo is not accessible through the current GitHub App installation. Choose an accessible repo to change it."
          : repositories.data?.length
            ? "Feedback is filed as issues in this repo."
            : "Connect a GitHub App and install it on a repository in Settings."
      }
    >
      <SearchSelect
        id={id}
        label="GitHub repo"
        value={value}
        onValueChange={onChange}
        options={[
          ...(currentUnavailable ? [{ value, label: unavailableLabel, disabled: true }] : []),
          ...(repositories.data ?? []).map(({ fullName }) => ({
            value: fullName,
            label: fullName,
          })),
        ]}
        searchPlaceholder="Search owner or repository…"
        emptyText={
          repositories.isPending
            ? "Loading repositories…"
            : repositories.isError
              ? "Couldn’t load repositories."
              : "No matching repositories."
        }
        // The kit's trigger is a compact toolbar button; in a form it reads as a field.
        triggerClassName="h-9 w-full justify-between rounded-xl border border-border bg-transparent px-3.5 text-sm text-foreground dark:border-input dark:bg-input/30 dark:hover:bg-input/50"
        contentClassName="w-(--anchor-width)"
      >
        <span className="truncate">
          {currentUnavailable ? unavailableLabel : value || "Choose a repository"}
        </span>
        <ChevronsUpDown className="size-4 text-muted-foreground" />
      </SearchSelect>
      {repositories.isError && (
        <Text tone="destructive">
          Couldn’t load repositories. Refresh GitHub settings and try again.
        </Text>
      )}
      {!repositories.isPending && !repositories.isError && repositories.data?.length === 0 && (
        <Text variant="meta">No accessible repositories yet.</Text>
      )}
    </Field>
  );
}
