# Конфигурация Farm

### `projects`
- *Record<string, FarmConfig>* - без `farmProvider`, `projects`.
- *Required*
- Только глобально
> Список проектов и переопределения конфигурации.

### `defaultProject`
- *String*
- *Required*
- Только глобально
> Проект по умолчанию.

### `repositoryPath`
- *String*
- *Required*
> Путь к репозиторию. Пример: `data-ui/farm`.

Формат Git репозитория: `https://github.com/<repositoryPath>.git`.

### `instanceStopTimeout`
- *Number*
- *Optional*
> Время в мс, по истечении которого инстанс будет остановлен. По умолчанию 1 час. При включённом `instanceActivityTrackingEnabled` активность, зарегистрированная через `touchInstance`, перезапускает таймер. Это значение используется, если для конкретного инстанса не указан свой `stopTimeout`. Если установлено в `-1`, инстансы будут жить вечно (автоматическая остановка отключена).

### `instanceActivityTrackingEnabled`
- *Boolean*
- *Optional*
> Включает остановку по времени последней активности. По умолчанию `false`. Когда настройка выключена, `touchInstance` не обновляет время активности, а таймер считается только от запуска процесса. Входной прокси должен посылать сигнал активности только для подходящих запросов и исключать проверки состояния.

### `instanceDeleteTimeout`
- *Number*
- *Optional*
> Время в мс с момента **создания**, по истечении которого **сгенерированные** инстансы ставятся в очередь на удаление (в БД статус остаётся `generated`, как и у остановленных). Если не задано — по умолчанию **30 суток**. Инстансы, которые провайдер по-прежнему считает **running**, в очередь на удаление не попадают. Значение `0` или отрицательное число отключает автоудаление.

### `urlTemplate`
- *String*
- *required* для проекта, *optional* для глобального.
> Шаблон URL инстанса по умолчанию. Пример: `https://{hash}.farm.project.com`
>
> Доступные теги: `{hahs}`, `{project}`.

### `autoStartDelay`
- *Number*
- *Optional*
> Время в мс, по истечении которого инстанс будет запущен в UI. По умолчанию 1 сек.

### `maxConcurrentBuilds`
- *Number*
- *Optional*
> Максимальное количество одновременных сборок. По умолчанию 3.

### `requeueInterruptedBuilds`
- *Boolean*
- *Optional*
> При старте возвращать в очередь сборки, которые предыдущий процесс фермы оставил в статусе `generating`. Без этого такие сборки остаются в `generating` и занимают слоты сборки, пока их не пересоберут. По умолчанию `false`.
>
> Включайте, только если с базой работает один процесс фермы. Если процессы пересекаются, например при rolling update в k8s, новый процесс заберёт сборки, которые старый ещё выполняет. В k8s разворачивайте ферму со стратегией `Recreate`.

### `maxRunningInstances`
- *Number*
- *Optional*
> Максимальное количество запущенных инстансов. По умолчанию без ограничения. Когда лимит достигнут, новые сборки будут отклонены.

### `instanceHashLength`
- *Number*
- *Optional*
> Максимальная длина хэша инстанса. Если задано, хэш обрезается до этой длины. Минимальное значение — 4; если не задано, обрезка не применяется.

### `defaultBranch`
- *String*
- *Required*
> Ветка VCS по умолчанию.

### `vcs`
- *String*
- *Required*
> Тип VCS "git".

### `vcsCredentials`
- *Object*
- *Optional*
> Конфигурация для учетных данных VCS.
>
> Пример для GitHub:
> ```json
> {
>   "git": {
>     "hostname": "github.com",
>     "authTokenEnvName": "GITHUB_TOKEN",
>     "webhookEventNameHeader": "X-GitHub-Event"
>   }
> }
> ```

> Локальный Git checkout клонирует `https://{hostname}/{repositoryPath}.git` и передает токен через временный скрипт `GIT_ASKPASS`. Токен не включается в URL клонирования или аргументы команды.
>
> Kubernetes checkout пока включает учетные данные в URL клонирования, передаваемый init-контейнеру. Переход этого пути на Kubernetes Secret и credential helper выполняется отдельно, локальная доработка askpass его не покрывает.

> Webhook с заголовком `X-GitHub-Event` будет связан с Git провайдером.

**Значения по умолчанию**:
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
> Будет добавлен к пути перед работой с кодом приложения.

### `farmProvider`
- *Object*
- *Required*
> Конфигурация провайдера. Подробнее в документации провайдера.
> - [Docker](./farm-config-json-docker-provider.md)
> - [K8s](./farm-config-json-k8s-provider.md)
