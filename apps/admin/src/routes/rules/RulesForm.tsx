import {
  ApiError,
  fieldErrorsFromApi,
  listRuleFields,
  messageFor,
  reviewRuleEdits,
  RULE_GROUPS,
  type ParkRules,
  type RuleChange,
} from '@wildoralk/shared'
import { Banner, Button, TextField } from '@wildoralk/ui'
import { useEffect, useState, type FormEvent } from 'react'
import { useBlocker } from 'react-router'
import { Card } from '../../components/Card.tsx'
import { useSaveRules } from '../../hooks/useRules.ts'
import { formatDateTime } from '../../lib/dates.ts'

interface RulesFormProps {
  rules: ParkRules
  onReload: () => Promise<void>
  reloading: boolean
}

export function RulesForm({ rules, onReload, reloading }: RulesFormProps) {
  // Only what the admin typed is state. The changes, errors and request are worked out from it
  // on every render, so the panel can never disagree with the form.
  const [typed, setTyped] = useState<Partial<Record<string, string>>>({})
  const save = useSaveRules()
  const { edits, errors, request } = reviewRuleEdits(rules, typed)
  const unsaved = edits.length > 0
  const conflict = save.error instanceof ApiError && save.error.code === 'CONFLICT'
  const serverErrors = save.error instanceof ApiError ? fieldErrorsFromApi(save.error) : {}

  // Closing the tab, or following a link, must not silently lose what was typed.
  const blocker = useBlocker(unsaved)
  useEffect(() => {
    if (!unsaved) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [unsaved])

  function discard() {
    setTyped({})
    save.reset()
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!unsaved || !request || save.isPending) return
    save.mutate(request, { onSuccess: () => setTyped({}) })
  }

  const fields = listRuleFields(rules)

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start"
    >
      <div className="space-y-6">
        {RULE_GROUPS.map((group) => (
          <Card key={group} title={group}>
            <div className="grid gap-6 sm:grid-cols-2 sm:items-start">
              {fields
                .filter((field) => field.group === group)
                .map(({ path, name, unit, help, min, max, value }) => (
                  <TextField
                    key={path}
                    label={name}
                    hint={`${help} From ${min} to ${max} ${unit}.`}
                    inputMode="numeric"
                    autoComplete="off"
                    disabled={save.isPending}
                    value={typed[path] ?? String(value)}
                    error={errors[path] ?? serverErrors[path]}
                    onChange={(event) => {
                      const text = event.target.value
                      setTyped((current) => ({ ...current, [path]: text }))
                    }}
                  />
                ))}
            </div>
          </Card>
        ))}
      </div>

      <div className="space-y-6 lg:sticky lg:top-6">
        {blocker.state === 'blocked' ? (
          <Card title="Leave without saving?">
            <div className="space-y-3">
              <p role="alert">Your unsaved changes will be lost.</p>
              <Button onClick={() => blocker.reset()}>Stay on this page</Button>
              <Button variant="danger" onClick={() => blocker.proceed()}>
                Leave without saving
              </Button>
            </div>
          </Card>
        ) : null}
        <Card title={unsaved ? `Unsaved changes (${edits.length})` : 'Unsaved changes'}>
          <div className="space-y-4">
            {save.error ? <Banner tone="error" message={messageFor(save.error)} /> : null}
            {save.isSuccess && !unsaved ? <Banner tone="info" message="Rules saved." /> : null}
            {unsaved ? (
              <>
                <ChangeList changes={edits} />
                <p className="text-sm text-ink-muted">
                  Saved changes are logged with your name and the time.
                </p>
                {request ? null : (
                  <p className="text-sm font-semibold text-danger-700">
                    Correct the values marked with an error to save.
                  </p>
                )}
                {conflict ? (
                  <Button loading={reloading} onClick={() => void onReload()}>
                    Discard mine and reload
                  </Button>
                ) : (
                  <>
                    <Button type="submit" loading={save.isPending} disabled={!request}>
                      Save changes
                    </Button>
                    <Button variant="secondary" disabled={save.isPending} onClick={discard}>
                      Discard
                    </Button>
                  </>
                )}
              </>
            ) : (
              <p className="text-ink-muted">Nothing to save.</p>
            )}
          </div>
        </Card>
        <Card title="Last saved">
          <p className="text-sm text-ink-muted">
            Version {rules.version}
            {rules.lastSaved
              ? `, ${formatDateTime(rules.lastSaved.at)} by ${rules.lastSaved.by ?? 'a former admin'}`
              : ', not changed yet'}
          </p>
          {rules.lastSaved ? (
            <div className="mt-4">
              <ChangeList changes={rules.lastSaved.changes} />
            </div>
          ) : null}
        </Card>
      </div>
    </form>
  )
}

/** Old and new values, for unsaved edits (typed text) and saved changes (numbers). */
function ChangeList({
  changes,
}: {
  changes: (Pick<RuleChange, 'name' | 'unit' | 'from'> & { to: number | string })[]
}) {
  return (
    <ul className="space-y-3">
      {changes.map(({ name, unit, from, to }) => (
        <li key={name} className="border-l-4 border-sand-300 pl-4">
          <p className="font-medium">{name}</p>
          <p className="text-sm text-ink-muted">
            From {from} to {to === '' ? '(empty)' : to} {unit}
          </p>
        </li>
      ))}
    </ul>
  )
}
