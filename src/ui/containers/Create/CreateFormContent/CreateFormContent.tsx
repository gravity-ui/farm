import React from 'react';

import {FormRow} from '@gravity-ui/components';
import {idle, useQueryData} from '@gravity-ui/data-source';
import {Button, TextInput, sp, spacing} from '@gravity-ui/uikit';
import type {AxiosError} from 'axios';
import type {FormRenderProps} from 'react-final-form';
import {useForm, useFormState} from 'react-final-form';

import {EditorField} from '../../../components/Fields/EditorField/EditorField';
import {SelectField} from '../../../components/Fields/SelectField/SelectField';
import {TextField} from '../../../components/Fields/TextField/TextField';
import {VariablesFieldRow} from '../../../components/Fields/VariablesFieldRow/VariablesFieldRow';
import {getInstancesConfigsSource} from '../../../data-sources';
import {useDebouncedValue} from '../../../hooks/useDebouncedValue';
import {ci18n} from '../../../i18n-common/ci18n';
import {toaster} from '../../../services/toaster';
import {
    getErrorMessageFromAxios,
    getGlobalFarmConfig,
    getProjectFarmConfig,
} from '../../../utils/common';
import {makeFieldRequired} from '../../../utils/validation';
import type {FormValue} from '../types';

import {BranchSuggestionsSelector} from './BranchSuggestionsSelector';
import {
    LegacyBranchSelector,
    RefSelector,
    encodeBranchRef,
    supportsGitHubRefs,
    supportsRefSelector,
} from './RefSelector';
import {i18n} from './i18n';

interface FormContentProps extends FormRenderProps<FormValue> {}

export const CreateFormContent = ({
    handleSubmit,
    submitting,
    hasSubmitErrors,
    hasValidationErrors,
}: FormContentProps) => {
    const formApi = useForm<FormValue>();
    const {
        values: {project, branch, vcs, instanceConfigName},
    } = useFormState<FormValue>({
        subscription: {
            values: true,
        },
    });
    const [refReady, setRefReady] = React.useState(false);
    const projectConfig = getProjectFarmConfig(project);
    const refSelectorSupported = supportsRefSelector(projectConfig);
    const ProjectRefSelector = supportsGitHubRefs(projectConfig)
        ? RefSelector
        : BranchSuggestionsSelector;
    const selectionReady = !refSelectorSupported || refReady;
    const instanceConfigsParams = useDebouncedValue(
        {
            project,
            branch,
            vcs,
        },
        [project, branch, vcs],
    );

    const canLoadInstanceConfigs =
        selectionReady &&
        Boolean(branch) &&
        instanceConfigsParams.project === project &&
        instanceConfigsParams.branch === branch &&
        instanceConfigsParams.vcs === vcs;
    const instanceConfigsQuery = useQueryData(
        getInstancesConfigsSource,
        canLoadInstanceConfigs ? instanceConfigsParams : idle,
    );
    const instanceConfigNames = instanceConfigsQuery.data;
    const instanceConfigNameRequired = Boolean(instanceConfigNames?.length);
    const instanceConfigsResolved =
        canLoadInstanceConfigs &&
        (instanceConfigsQuery.isFetchedAfterMount ||
            (!instanceConfigsQuery.isFetching &&
                (instanceConfigsQuery.isSuccess || instanceConfigsQuery.isError)));
    const configScope = JSON.stringify([project, vcs, branch, instanceConfigNameRequired]);
    const [syncedConfigScope, setSyncedConfigScope] = React.useState(configScope);
    const configScopeSynced = syncedConfigScope === configScope;
    const configsReady = instanceConfigsResolved && configScopeSynced;
    const canSubmit =
        configsReady &&
        (!instanceConfigNames?.length || instanceConfigNames.includes(instanceConfigName));

    const projectOptions = React.useMemo(() => {
        const projects = getGlobalFarmConfig().projects;
        if (!projects) {
            return [];
        }

        return Object.keys(projects).map((p) => ({
            value: p,
            content: p,
        }));
    }, []);

    const instanceConfigNameOptions = React.useMemo(
        () =>
            instanceConfigNames?.map((config) => ({
                value: config,
                content: config,
            })),
        [instanceConfigNames],
    );

    React.useEffect(() => {
        if (instanceConfigsQuery.error) {
            toaster.add({
                name: 'instanceConfigs-error',
                title: ci18n('error-title'),
                content: getErrorMessageFromAxios(
                    instanceConfigsQuery.error as AxiosError<{message?: string}>,
                ),
                theme: 'danger',
            });
        } else {
            toaster.remove('instanceConfigs-error');
        }
    }, [instanceConfigsQuery.error]);

    React.useEffect(() => {
        if (!instanceConfigsResolved) {
            return;
        }

        const {instanceConfigName: currentName} = formApi.getState().values;
        if (instanceConfigNames?.length) {
            if (!instanceConfigNames.includes(currentName)) {
                formApi.change('instanceConfigName', instanceConfigNames[0]);
            }
        } else if (!configScopeSynced && currentName) {
            formApi.change('instanceConfigName', '');
        }

        if (!configScopeSynced) {
            setSyncedConfigScope(configScope);
        }
    }, [configScope, configScopeSynced, formApi, instanceConfigNames, instanceConfigsResolved]);

    const onProjectChange = React.useCallback(
        (newProject: string) => {
            const projectFarmConfig = getProjectFarmConfig(newProject);
            const projectVCS = projectFarmConfig.vcs;
            const projectBranch = projectFarmConfig.defaultBranch;

            formApi.batch(() => {
                if (projectVCS) {
                    formApi.change('vcs', projectVCS);
                }

                formApi.change(
                    'branch',
                    supportsGitHubRefs(projectFarmConfig)
                        ? encodeBranchRef(projectBranch || '')
                        : projectBranch || '',
                );
                setRefReady(false);
            });
        },
        [formApi],
    );

    return (
        <form
            onSubmit={(event) => {
                if (!canSubmit) {
                    event.preventDefault();
                    return;
                }
                return handleSubmit(event);
            }}
        >
            <div className={sp({mt: 8})} style={{width: '500px'}}>
                <FormRow label={i18n('project-name')} required>
                    <SelectField
                        name="project"
                        options={projectOptions}
                        onSpyChange={onProjectChange}
                    />
                </FormRow>

                <FormRow label={i18n('branch')} required>
                    {refSelectorSupported ? (
                        <ProjectRefSelector
                            key={project}
                            project={project}
                            onReadyChange={setRefReady}
                        />
                    ) : (
                        <LegacyBranchSelector key={project} project={project} />
                    )}
                </FormRow>

                <FormRow label={i18n('description')}>
                    <EditorField name="description" />
                </FormRow>

                <FormRow label={i18n('url-template')}>
                    <TextField name="urlTemplate" />
                </FormRow>

                <FormRow label={i18n('instance-config')} required={instanceConfigNameRequired}>
                    {!configsReady ? (
                        <TextInput disabled value={instanceConfigName} />
                    ) : instanceConfigNameRequired ? (
                        <SelectField
                            name="instanceConfigName"
                            options={instanceConfigNameOptions}
                            fieldConfig={{validate: makeFieldRequired}}
                        />
                    ) : (
                        <TextField name="instanceConfigName" />
                    )}
                </FormRow>

                <VariablesFieldRow name="variables" title={i18n('variables')} />
                <VariablesFieldRow name="runVariables" title={i18n('run-variables')} />
                <VariablesFieldRow name="labels" title={i18n('labels')} />

                <Button
                    view="action"
                    size="l"
                    type="submit"
                    loading={submitting || (selectionReady && Boolean(branch) && !configsReady)}
                    disabled={hasSubmitErrors || hasValidationErrors || !canSubmit}
                    className={spacing({mt: 8})}
                >
                    {ci18n('create')}
                </Button>
            </div>
        </form>
    );
};
