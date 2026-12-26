# Farm configuration

### `projects`
- *Record<string, FarmConfig>* - omit `farmProvider`, `projects`.
- *Required*
- Only global
> List of projects and configuration overrides.

### `defaultProject`
- *String*
- *Required*
- Only global
> Default project.

### `repositoryPath`
- *String*
- *Required*
> Repository path. Example: `data-ui/farm`.

Git repository format: `https://github.com/<repositoryPath>.git`.

### `instanceStopTimeout`
- *Number*
- *Optional*
> Ms time after which instance will be stopped. Default is 1 hour. When `instanceActivityTrackingEnabled` is true, activity recorded through `touchInstance` restarts this timer. This value is used if a specific instance does not have its own `stopTimeout` set. If set to `-1`, instances will live forever (automatic stopping is disabled).

### `instanceActivityTrackingEnabled`
- *Boolean*
- *Optional*
> Enables activity-based stopping. Defaults to `false`. When disabled, `touchInstance` does not update activity and the stop timer uses only the provider's process start time. The request-routing layer must send activity signals only for eligible traffic and exclude health checks.

### `instanceDeleteTimeout`
- *Number*
- *Optional*
> Ms after creation after which only **generated** instances are removed (same lifecycle status as when stopped: rows stay `generated` in DB). Default is **30 days** when omitted. Instances the provider still reports as **running** are not queued for deletion. Set to `0` or a negative value to turn off automatic deletion.

### `urlTemplate`
- *String*
- *required* for project, *optional* for global.
> Default instance url template. Example: `https://{hash}.farm.project.com`
>
> Available tags: `{hahs}`, `{project}`.

### `autoStartDelay`
- *Number*
- *Optional*
> Ms time after which instance will be started in UI. Default is 1 sec.

### `maxConcurrentBuilds`
- *Number*
- *Optional*
> Maximum number of concurrent builds. Default is 3.

### `requeueInterruptedBuilds`
- *Boolean*
- *Optional*
> On startup, return builds left in `generating` by a previous farm process to the queue. Without it such builds stay `generating` and take build slots until they are regenerated. Default is `false`.
>
> Enable only when one farm process works with the database at a time. If processes overlap, for example during a rolling update in k8s, the new process takes over builds that the old one is still running. In k8s, deploy the farm with the `Recreate` strategy.

### `maxRunningInstances`
- *Number*
- *Optional*
> Maximum number of running instances. No limit by default. When limit is reached, new builds will be rejected.

### `instanceHashLength`
- *Number*
- *Optional*
> Maximum length of instance hash. If set, the hash is truncated to this length. Minimum value is 4; when not set, no truncation is applied.

### `defaultBranch`
- *String*
- *Required*
> Default VCS branch.

### `vcs`
- *String*
- *Required*
> VCS type "git".

### `branchSuggestions`
- *Boolean*
- *Optional*
> Enable server-side branch suggestions in the create instance form for a project. Set this to `true` if its VCS provider supports searching branch names.
>
> The form calls `listBranches(project, {refType: 'branch', query})` as the user types. The provider returns matching branch names. With an omitted `query`, it can return an initial set of suggestions or an empty list. The form passes the selected name to the provider as returned.

### `vcsCredentials`
- *Object*
- *Optional*
> Configuration for VCS credentials.
>
> Example for GitHub:
> ```json
> {
>   "git": {
>     "hostname": "github.com",
>     "authTokenEnvName": "GITHUB_TOKEN",
>     "webhookEventNameHeader": "X-GitHub-Event"
>   }
> }
> ```

> Local Git checkout clones `https://{hostname}/{repositoryPath}.git` and supplies the token through a temporary `GIT_ASKPASS` helper. The token is not embedded in the clone URL or command arguments.
>
> Kubernetes checkout still embeds credentials in the clone URL passed to its init container. Moving that path to a Kubernetes Secret and a credential helper is a separate follow-up; the local askpass change does not cover it.

> Webhook with `X-GitHub-Event` header will be associate with Git provider.

**Default values**:
  - *authTokenEnvName*
    - `GIT_REPOSITORY_TOKEN`, `GH_TOKEN`
  - *webhookEventNameHeader*
    - *git*
      - `x-github-event`
  - *hostname*
    - *git*
      - `github.com`

### `monoRepoPath`
- *String*
- *Optional*
> Will be added to path before work with code of application.

### `farmProvider`
- *Object*
- *Required*
> Provider configuration. Read more in Provider documentation.
> - [Docker](./farm-config-json-docker-provider.md)
> - [K8s](./farm-config-json-k8s-provider.md)


