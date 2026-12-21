import React from 'react';

import {useQueryData} from '@gravity-ui/data-source';
import {BranchesRight, Tag} from '@gravity-ui/icons';
import {Button, Icon, Loader, Select, TextInput, sp} from '@gravity-ui/uikit';
import type {AxiosError} from 'axios';
import {useField} from 'react-final-form';

import type {ProjectFarmConfig} from '../../../../shared/common';
import {SelectField} from '../../../components/Fields/SelectField/SelectField';
import {TextField} from '../../../components/Fields/TextField/TextField';
import {listBranchesSource} from '../../../data-sources';
import {ci18n} from '../../../i18n-common/ci18n';
import {toaster} from '../../../services/toaster';
import {getErrorMessageFromAxios, getProjectFarmConfig} from '../../../utils/common';

import {i18n} from './i18n';
import type {RefType} from './useRefNames';
import {useRefNames} from './useRefNames';

export const supportsGitHubRefs = (config: ProjectFarmConfig) =>
    config.vcs === 'git' &&
    (config.vcsCredentials?.git?.hostname || 'github.com').includes('github');

export const supportsRefSelector = (config: ProjectFarmConfig) =>
    supportsGitHubRefs(config) || config.branchSuggestions === true;

export const LegacyBranchSelector = ({project}: {project: string}) => {
    const query = useQueryData(listBranchesSource, {project});
    React.useEffect(() => {
        if (query.error) {
            toaster.add({
                name: 'branches-error',
                title: ci18n('error-title'),
                content: getErrorMessageFromAxios(query.error as AxiosError<{message?: string}>),
                theme: 'danger',
            });
        } else {
            toaster.remove('branches-error');
        }
        return () => {
            toaster.remove('branches-error');
        };
    }, [query.error]);
    const options = query.data?.map((name) => ({value: name, content: name})) || [];
    return options.length ? (
        <SelectField name="branch" options={options} loading={query.isLoading} />
    ) : (
        <TextField name="branch" />
    );
};

export const encodeBranchRef = (name: string) =>
    /^refs\/(tags|heads)\//.test(name) ? `refs/heads/${name}` : name;

const decodeRef = (value: string) => value.replace(/^refs\/(tags|heads)\//, '');

export interface RefSelectorProps {
    project: string;
    onReadyChange(ready: boolean): void;
}

export const RefSelector = ({project, onReadyChange}: RefSelectorProps) => {
    const {input} = useField<string>('branch');
    const [refType, setRefType] = React.useState<RefType>(() =>
        input.value.startsWith('refs/tags/') ? 'tag' : 'branch',
    );
    const [filter, setFilter] = React.useState('');
    const [retry, setRetry] = React.useState(0);
    const [manual, setManual] = React.useState(false);
    const previousProject = React.useRef(project);
    const value = decodeRef(input.value);
    const validType =
        refType === 'tag'
            ? input.value.startsWith('refs/tags/')
            : !input.value.startsWith('refs/tags/');
    const {names, loading, error} = useRefNames({
        project,
        refType,
        filter,
        retry,
        selectedName: value,
        errorTitle: i18n('ref-error'),
    });
    const ready =
        !loading && validType && Boolean(value.trim()) && (error ? manual : names.includes(value));

    const encodeRef = (name: string) => {
        if (!name) {
            return name;
        }

        return refType === 'tag' ? `refs/tags/${name}` : encodeBranchRef(name);
    };
    const options = names.map((name) => ({
        value: encodeRef(name),
        content: name,
    }));

    React.useEffect(() => {
        onReadyChange(ready);
    }, [ready, onReadyChange]);

    React.useEffect(() => {
        if (previousProject.current !== project) {
            previousProject.current = project;
            setRefType('branch');
            setFilter('');
        }
    }, [project]);

    const switchType = (nextType: RefType) => {
        if (nextType === refType) {
            return;
        }
        setManual(false);
        setRefType(nextType);
        setFilter('');
        input.onChange(
            nextType === 'branch'
                ? encodeBranchRef(getProjectFarmConfig(project).defaultBranch || '')
                : '',
        );
        onReadyChange(false);
    };

    return (
        <div style={{display: 'flex', gap: 'var(--g-spacing-2)', minWidth: 0}}>
            <div style={{flex: 1, minWidth: 0}} aria-busy={loading}>
                {error ? (
                    <div
                        style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 'var(--g-spacing-2)',
                        }}
                    >
                        {manual ? (
                            <TextInput
                                aria-label={i18n(
                                    refType === 'branch' ? 'manual-branch' : 'manual-tag',
                                )}
                                placeholder={i18n(
                                    refType === 'branch' ? 'manual-branch' : 'manual-tag',
                                )}
                                value={validType ? value : ''}
                                onUpdate={(name) => input.onChange(encodeRef(name))}
                                onFocus={() => input.onFocus()}
                                onBlur={() => input.onBlur()}
                            />
                        ) : (
                            <Button type="button" onClick={() => setManual(true)}>
                                {i18n('ref-manual')}
                            </Button>
                        )}
                        <Button
                            type="button"
                            onClick={() => {
                                setManual(false);
                                setRetry((previous) => previous + 1);
                                onReadyChange(false);
                            }}
                        >
                            {i18n('ref-retry')}
                        </Button>
                    </div>
                ) : (
                    <Select
                        width="max"
                        aria-label={i18n(refType === 'branch' ? 'branches' : 'tags')}
                        value={input.value ? [input.value] : []}
                        options={options}
                        placeholder={loading ? <Loader size="s" /> : undefined}
                        renderSelectedOption={(option) => (
                            <span
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 'var(--g-spacing-2)',
                                }}
                            >
                                {loading && <Loader size="s" />}
                                <span>{option.content ?? decodeRef(option.value)}</span>
                            </span>
                        )}
                        filterable
                        filter={filter}
                        onFilterChange={(nextFilter) => {
                            if (nextFilter !== filter) {
                                setFilter(nextFilter);
                                onReadyChange(false);
                            }
                        }}
                        filterOption={(option, query) => !query || option.content === query}
                        filterPlaceholder={i18n('ref-search')}
                        loading={loading}
                        renderEmptyOptions={() => (
                            <div className={sp({p: 3})}>{i18n('ref-empty')}</div>
                        )}
                        onUpdate={(values) => input.onChange(values[0] || '')}
                        onFocus={() => input.onFocus()}
                        onBlur={() => input.onBlur()}
                    />
                )}
            </div>
            {(['branch', 'tag'] as const).map((type) => (
                <Button
                    key={type}
                    type="button"
                    view="outlined"
                    selected={refType === type}
                    aria-pressed={refType === type}
                    aria-label={i18n(type === 'branch' ? 'branches' : 'tags')}
                    title={i18n(type === 'branch' ? 'branches' : 'tags')}
                    onClick={() => switchType(type)}
                >
                    <Icon data={type === 'branch' ? BranchesRight : Tag} />
                </Button>
            ))}
        </div>
    );
};
