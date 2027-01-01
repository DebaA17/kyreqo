import { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Send,
  Play,
  Terminal,
  Shield,
  Folder,
  X,
  Copy,
  Check,
  Sparkles,
  AlertCircle,
  RotateCcw,
  Settings,
  ImageIcon,
  Trash2,
  Radio,
  Globe,
  Zap,
  HelpCircle,
  Eye,
  EyeOff,
  Key,
  WrapText,
} from 'lucide-react';
import GraphQLPanel from '../components/GraphQLPanel';
import WebSocketPanel from '../components/WebSocketPanel';
import BenchmarkModal from '../components/BenchmarkModal';
import { useAuthStore } from '../store/authStore';
import WorkspaceSwitcher from '../components/WorkspaceSwitcher';
import CollectionsExplorer from '../components/CollectionsExplorer';
import useWorkspaceStore from '../store/workspaceStore';
import useCollectionStore from '../store/collectionStore';
import { apiClient } from '../api/client';
import EnvironmentSelector from '../components/EnvironmentSelector';
import useEnvironmentStore from '../store/environmentStore';
import {
  substituteVariables,
  substituteVariablesInObject,
  getActiveVariables,
} from '../utils/variables';
import useOnboardingStore from '../store/onboardingStore';
import OnboardingWizard from '../components/OnboardingWizard';
import HistorySidebar from '../components/HistorySidebar';
import { RequestHistory } from '../types/history';
import useHistoryStore from '../store/historyStore';
import { useEffect, useCallback } from 'react';
import TwoFactorSettings from '../components/TwoFactorSettings';
import KeyboardShortcutsModal from '../components/KeyboardShortcutsModal';
import ImportCurlModal from '../components/ImportCurlModal';
import { ParsedCurl } from '../utils/curlParser';
import { isChristmasSeason, triggerChristmasConfetti } from '../utils/seasonal';

interface RequestHeader {
  key: string;
  value: string;
  enabled: boolean;
}

interface QueryParam {
  key: string;
  value: string;
  enabled: boolean;
}

// Splits a URL into its base path, query string, and #fragment (kept intact
// and reattached verbatim so it's never treated as part of the query string).
const splitUrl = (rawUrl: string): { basePath: string; queryString: string; fragment: string } => {
  const hashIndex = rawUrl.indexOf('#');
  const withoutFragment = hashIndex === -1 ? rawUrl : rawUrl.slice(0, hashIndex);
  const fragment = hashIndex === -1 ? '' : rawUrl.slice(hashIndex);

  const queryIndex = withoutFragment.indexOf('?');
  if (queryIndex === -1) {
    return { basePath: withoutFragment, queryString: '', fragment };
  }

  return {
    basePath: withoutFragment.slice(0, queryIndex),
    queryString: withoutFragment.slice(queryIndex + 1),
    fragment,
  };
};

// Parses the query string of a URL into a QueryParam grid, always keeping a
// trailing blank row so the user has somewhere to type a new param. Rows the
// user had disabled are carried over (unless the URL now redefines that key)
// since a disabled param is intentionally absent from the URL text itself.
const parseUrlToParams = (rawUrl: string, previousParams: QueryParam[] = []): QueryParam[] => {
  const { queryString } = splitUrl(rawUrl);

  const parsed: QueryParam[] = [];
  const parsedKeys = new Set<string>();
  if (queryString) {
    const searchParams = new URLSearchParams(queryString);
    searchParams.forEach((value, key) => {
      parsed.push({ key, value, enabled: true });
      parsedKeys.add(key);
    });
  }

  const retainedDisabled = previousParams.filter(
    p => !p.enabled && p.key.trim() !== '' && !parsedKeys.has(p.key)
  );

  return [...parsed, ...retainedDisabled, { key: '', value: '', enabled: true }];
};

// Rebuilds a URL from its base path plus the currently enabled params,
// dropping disabled/blank rows from the query string (they stay in the grid).
const buildUrlFromParams = (rawUrl: string, params: QueryParam[]): string => {
  const { basePath, fragment } = splitUrl(rawUrl);

  const enabledParams = params.filter(p => p.enabled && p.key.trim() !== '');
  if (enabledParams.length === 0) {
    return `${basePath}${fragment}`;
  }

  const searchParams = new URLSearchParams();
  enabledParams.forEach(p => searchParams.append(p.key, p.value));
  return `${basePath}?${searchParams.toString()}${fragment}`;
};
// Common HTTP Header Keys for autocomplete
const COMMON_HEADER_KEYS = [
  'Accept',
  'Accept-Encoding',
  'Accept-Language',
  'Authorization',
  'Cache-Control',
  'Connection',
  'Content-Length',
  'Content-Type',
  'Cookie',
  'Host',
  'Origin',
  'Referer',
  'User-Agent',
  'X-Requested-With',
  'X-CSRFToken',
  'X-Forwarded-For',
  'X-Forwarded-Proto',
  'X-Real-IP',
];

// Common HTTP Header Values for autocomplete
const COMMON_HEADER_VALUES = [
  'application/json',
  'application/x-www-form-urlencoded',
  'multipart/form-data',
  'text/plain',
  'text/html',
  'application/xml',
  'application/javascript',
  'image/png',
  'image/jpeg',
  'Bearer ',
  'Basic ',
  'no-cache',
  'no-store',
  'max-age=0',
  'must-revalidate',
  'keep-alive',
  'close',
];

const getStatusText = (code: number): string => {
  const statusMap: Record<number, string> = {
    200: 'OK',
    201: 'Created',
    202: 'Accepted',
    204: 'No Content',
    301: 'Moved Permanently',
    302: 'Found',
    304: 'Not Modified',
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    405: 'Method Not Allowed',
    500: 'Internal Server Error',
    502: 'Bad Gateway',
    503: 'Service Unavailable',
    504: 'Gateway Timeout',
  };
  return statusMap[code] || '';
};

const formatSize = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const formatProfileError = (errorStr: string | null): string => {
  if (!errorStr) return '';
  try {
    if (errorStr.startsWith('{') && errorStr.endsWith('}')) {
      const parsed = JSON.parse(errorStr);
      return Object.entries(parsed)
        .map(([field, messages]) => {
          const fieldName = field
            .split('_')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1))
            .join(' ');
          const msgList = Array.isArray(messages) ? messages.join(', ') : String(messages);
          return `${fieldName}: ${msgList}`;
        })
        .join('\n');
    }
  } catch {
    // ignore
  }
  return errorStr;
};

export default function Dashboard() {
  const { openWizard } = useOnboardingStore();
  const [requestType, setRequestType] = useState<'http' | 'websocket' | 'graphql'>('http');
  const [showBenchmarkModal, setShowBenchmarkModal] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [copiedHeaderKey, setCopiedHeaderKey] = useState<string | null>(null);
  const [areAllHeadersCopied, setAreAllHeadersCopied] = useState(false);
  const [isCurlCopied, setIsCurlCopied] = useState(false);
  const [isCurlSaved, setIsCurlSaved] = useState(false);
  const [urlSuggestions, setUrlSuggestions] = useState<string[]>([]);
  const [showUrlSuggestions, setShowUrlSuggestions] = useState(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [activeSidebarTab, setActiveSidebarTab] = useState<'collections' | 'history'>(
    'collections'
  );
  const { syncFromUser } = useOnboardingStore();
  const [prettifyError, setPrettifyError] = useState<string | null>(null);
  const { environments, activeEnvironmentId } = useEnvironmentStore();
  const { currentWorkspaceId } = useWorkspaceStore();

  // Autocomplete state for environment variables
  const [envSuggestions, setEnvSuggestions] = useState<string[]>([]);
  const [showEnvSuggestions, setShowEnvSuggestions] = useState(false);
  const [activeEnvSuggestionIndex, setActiveEnvSuggestionIndex] = useState(-1);
  const [envAutocompleteField, setEnvAutocompleteField] = useState<'url' | 'body' | null>(null);
  const [envTriggerIndex, setEnvTriggerIndex] = useState(-1);
  const { collections, fetchCollections } = useCollectionStore();
  const { user, logout, updateProfile, isLoading, loadProfile, error, clearError } = useAuthStore();
  const [method, setMethod] = useState<
    'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'QUERY' | 'HEAD' | 'OPTIONS'
  >('GET');
  const [url, setUrl] = useState('https://jsonplaceholder.typicode.com/todos/1');
  const [headers, setHeaders] = useState<RequestHeader[]>([
    { key: 'Content-Type', value: 'application/json', enabled: true },
  ]);
  const [queryParams, setQueryParams] = useState<QueryParam[]>([
    { key: '', value: '', enabled: true },
  ]);
  const [body, setBody] = useState('{\n  "name": "Kyreqo Dev",\n  "status": "active"\n}');
  const [activeTab, setActiveTab] = useState<'params' | 'headers' | 'body' | 'auth' | 'settings'>(
    'headers'
  );
  const [authType, setAuthType] = useState<'none' | 'bearer' | 'basic'>('none');
  const [authBearerToken, setAuthBearerToken] = useState('');
  const [authBasicUsername, setAuthBasicUsername] = useState('');
  const [authBasicPassword, setAuthBasicPassword] = useState('');
  const [showAuthSecret, setShowAuthSecret] = useState(false);
  const [timeoutMs, setTimeoutMs] = useState<number>(10000);
  const [response, setResponse] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [responseHeaders, setResponseHeaders] = useState<Record<string, string>>({});
  const [responseTab, setResponseTab] = useState<'body' | 'headers'>('body');
  const [wordWrap, setWordWrap] = useState(true);
  const [statusInfo, setStatusInfo] = useState<{ code: number; time: number; size: number } | null>(
    null
  );
  const [showResetConfirmModal, setShowResetConfirmModal] = useState(false);
  const [showKeyboardShortcuts, setShowKeyboardShortcuts] = useState(false);
  const [showImportCurlModal, setShowImportCurlModal] = useState(false);
  const [showSaveRequestModal, setShowSaveRequestModal] = useState(false);
  const [saveRequestName, setSaveRequestName] = useState('');
  const [saveCollectionId, setSaveCollectionId] = useState<number | ''>('');
  const MAX_RENDER_SIZE = 2 * 1024 * 1024;
  const [editProfile, setEditProfile] = useState<boolean>(false);
  const [showProfileUpdateModal, setShowProfileUpdateModal] = useState<boolean>(false);
  const [firstName, setFirstName] = useState(user?.first_name ?? '');
  const [lastName, setLastName] = useState(user?.last_name ?? '');
  const [avatar, setAvatar] = useState(user?.avatar ?? '');
  const PRESET_AVATARS = [
    { name: 'Adventurer', url: 'https://api.dicebear.com/7.x/adventurer/svg?seed=Felix' },
    { name: 'Bottts', url: 'https://api.dicebear.com/7.x/bottts/svg?seed=Aneka' },
    { name: 'Lorelei', url: 'https://api.dicebear.com/7.x/lorelei/svg?seed=Jack' },
    { name: 'Avataaars', url: 'https://api.dicebear.com/7.x/avataaars/svg?seed=Dusty' },
  ];
  const [customAvatar, setCustomAvatar] = useState('');

  const handleProfileUpdateChanges = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!firstName.trim()) {
      useAuthStore.setState({ error: '{"first_name":["This field may not be blank."]}' });
      return;
    }

    const finalAvatar = customAvatar.trim() || avatar;

    try {
      await updateProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        avatar: finalAvatar,
      });

      setShowProfileUpdateModal(false);
    } catch (err) {
      console.error(err);
    }
  };

  // Last Request Restore State
  const [lastRequest, setLastRequest] = useState<{
    method: string;
    url: string;
    headers: RequestHeader[];
    body: string;
  }>({
    method: 'GET',
    url: 'https://jsonplaceholder.typicode.com/todos/1',
    headers: [{ key: 'Content-Type', value: 'application/json', enabled: true }],
    body: '{\n  "name": "Kyreqo Dev",\n  "status": "active"\n}',
  });

  const handleSaveRequest = async () => {
    if (!saveRequestName.trim() || !saveCollectionId) return;

    try {
      const reqHeaders: Record<string, string> = {};
      headers.forEach(h => {
        if (h.enabled && h.key) reqHeaders[h.key] = h.value;
      });

      await apiClient('/api/requests/', {
        method: 'POST',
        body: JSON.stringify({
          collection: saveCollectionId,
          name: saveRequestName.trim(),
          url,
          method,
          headers: reqHeaders,
          query_params: {},
          body: body || '',
        }),
      });
      setShowSaveRequestModal(false);
      setSaveRequestName('');
      setSaveCollectionId('');
      if (currentWorkspaceId) {
        fetchCollections(currentWorkspaceId);
      }
    } catch (err) {
      alert('Failed to save request.');
    }
  };
  const handleDownloadResponse = () => {
    if (!response) return;

    const content = typeof response === 'string' ? response : JSON.stringify(response, null, 2);

    const blob = new Blob([content], {
      type: 'application/json',
    });

    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');

    a.href = url;
    a.download = 'response.json';

    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    URL.revokeObjectURL(url);
  };
  const handleHistorySelect = (history: RequestHistory) => {
    setMethod(
      history.method as 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'QUERY' | 'HEAD' | 'OPTIONS'
    );
    setUrl(history.url);
    setQueryParams(parseUrlToParams(history.url));

    if (history.headers) {
      const headerEntries = Object.entries(history.headers);
      if (headerEntries.length > 0) {
        setHeaders(
          headerEntries.map(([key, value]) => ({
            key,
            value: String(value),
            enabled: true,
          }))
        );
      }
    }

    if (history.body) {
      setBody(history.body);
    }
  };

  const addHeader = () => {
    setHeaders([...headers, { key: '', value: '', enabled: true }]);
  };

  const updateHeader = (
    index: number,
    field: 'key' | 'value' | 'enabled',
    val: string | boolean
  ) => {
    const updated = [...headers];
    updated[index] = { ...updated[index], [field]: val } as RequestHeader;
    setHeaders(updated);
  };

  const addQueryParam = () => {
    setQueryParams([...queryParams, { key: '', value: '', enabled: true }]);
  };

  const updateQueryParam = (
    index: number,
    field: 'key' | 'value' | 'enabled',
    val: string | boolean
  ) => {
    const updated = [...queryParams];
    updated[index] = { ...updated[index], [field]: val } as QueryParam;

    const last = updated[updated.length - 1];
    if (last.key.trim() !== '' || last.value.trim() !== '') {
      updated.push({ key: '', value: '', enabled: true });
    }

    setQueryParams(updated);
    setUrl(buildUrlFromParams(url, updated));
  };

  const removeQueryParam = (index: number) => {
    let updated = queryParams.filter((_, i) => i !== index);
    const last = updated[updated.length - 1];
    if (!last || last.key.trim() !== '' || last.value.trim() !== '') {
      updated = [...updated, { key: '', value: '', enabled: true }];
    }

    setQueryParams(updated);
    setUrl(buildUrlFromParams(url, updated));
  };
  const handlePrettifyJson = () => {
    if (!body || body.trim() === '') {
      setPrettifyError('No JSON to prettify');
      setTimeout(() => setPrettifyError(null), 2000);
      return;
    }

    try {
      const parsed = JSON.parse(body);
      const prettified = JSON.stringify(parsed, null, 2);
      setBody(prettified);
      setPrettifyError(null);
    } catch (error) {
      setPrettifyError('Invalid JSON format');
      setTimeout(() => setPrettifyError(null), 3000);
    }
  };
  const escapeShellDoubleQuotes = (value: string) => {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  };
  const getAuthorizationHeader = useCallback(
    (activeVariables: ReturnType<typeof getActiveVariables>) => {
      if (authType === 'bearer' && authBearerToken.trim()) {
        const token = substituteVariables(authBearerToken.trim(), activeVariables);
        return `Bearer ${token}`;
      }
      if (authType === 'basic' && (authBasicUsername || authBasicPassword)) {
        const username = substituteVariables(authBasicUsername, activeVariables);
        const password = substituteVariables(authBasicPassword, activeVariables);
        const bytes = new TextEncoder().encode(`${username}:${password}`);
        const binary = Array.from(bytes, b => String.fromCharCode(b)).join('');
        return `Basic ${btoa(binary)}`;
      }
      return null;
    },
    [authType, authBearerToken, authBasicUsername, authBasicPassword]
  );

  const generateCurlCommand = () => {
    const activeVariables = getActiveVariables(environments, activeEnvironmentId);

    const finalUrl = substituteVariables(url, activeVariables);

    const reqHeaders = headers
      .filter(header => header.enabled && header.key.trim())
      .map(header => ({
        key: header.key,
        value: substituteVariables(header.value, activeVariables),
      }));

    const authHeaderValue = getAuthorizationHeader(activeVariables);
    if (authHeaderValue && !reqHeaders.some(h => h.key.toLowerCase() === 'authorization')) {
      reqHeaders.push({ key: 'Authorization', value: authHeaderValue });
    }

    let finalBody = body;

    if (body) {
      try {
        const parsedBody = JSON.parse(body);
        const substitutedBody = substituteVariablesInObject(parsedBody, activeVariables);
        finalBody = JSON.stringify(substitutedBody, null, 2);
      } catch {
        finalBody = substituteVariables(body, activeVariables);
      }
    }

    let command = `curl -X ${method} "${finalUrl}"`;

    reqHeaders.forEach(header => {
      const escapedHeader = escapeShellDoubleQuotes(`${header.key}: ${header.value}`);

      command += ` -H "${escapedHeader}"`;
    });

    if (finalBody.trim() && !['GET'].includes(method)) {
      const escapedBody = escapeShellDoubleQuotes(finalBody);
      command += ` -d "${escapedBody}"`;
    }

    return command;
  };
  const handleCopyCurl = async () => {
    try {
      const curlCommand = generateCurlCommand();

      await navigator.clipboard.writeText(curlCommand);

      setIsCurlCopied(true);

      setTimeout(() => {
        setIsCurlCopied(false);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy cURL:', err);
    }
  };

  const handleCopyResponseHeader = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);

      setCopiedHeaderKey(key);

      setTimeout(() => {
        setCopiedHeaderKey(currentKey => (currentKey === key ? null : currentKey));
      }, 2000);
    } catch (err) {
      console.error(`Failed to copy response header "${key}":`, err);
    }
  };

  const handleCopyAllResponseHeaders = async () => {
    try {
      const headersText = Object.entries(responseHeaders)
        .map(([key, value]) => `${key}: ${value}`)
        .join('\n');

      await navigator.clipboard.writeText(headersText);

      setAreAllHeadersCopied(true);

      setTimeout(() => {
        setAreAllHeadersCopied(false);
      }, 2000);
    } catch (err) {
      console.error('Failed to copy response headers:', err);
    }
  };

  const handleSaveCurl = () => {
    try {
      const curlCommand = generateCurlCommand();

      const file = new Blob([curlCommand], {
        type: 'text/plain',
      });

      const downloadUrl = URL.createObjectURL(file);

      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `request_${Date.now()}.txt`;

      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      URL.revokeObjectURL(downloadUrl);

      setIsCurlSaved(true);

      setTimeout(() => {
        setIsCurlSaved(false);
      }, 2000);
    } catch (err) {
      console.error('Failed to save cURL:', err);
    }
  };
  const handleSend = useCallback(async () => {
    abortControllerRef.current?.abort();

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setLoading(true);
    setResponse(null);
    setStatusInfo(null);
    const startTime = Date.now();

    try {
      // Save last request for restore (deep copy headers, save template URL)
      setLastRequest({
        method: method,
        url: url,
        headers: headers.map(h => ({ ...h })),
        body: body || '',
      });

      const activeVariables = getActiveVariables(environments, activeEnvironmentId);

      const reqHeaders: Record<string, string> = {};
      headers.forEach(h => {
        if (h.enabled && h.key) {
          reqHeaders[h.key] = substituteVariables(h.value, activeVariables);
        }
      });

      const authHeaderValue = getAuthorizationHeader(activeVariables);
      const hasExplicitAuth = Object.keys(reqHeaders).some(
        k => k.toLowerCase() === 'authorization'
      );
      if (authHeaderValue && !hasExplicitAuth) {
        reqHeaders['Authorization'] = authHeaderValue;
      }

      const finalUrl = substituteVariables(url, activeVariables);

      let finalBody = body;
      if (body) {
        try {
          const parsedBody = JSON.parse(body);
          const substitutedBody = substituteVariablesInObject(parsedBody, activeVariables);
          finalBody = JSON.stringify(substitutedBody, null, 2);
        } catch {
          finalBody = substituteVariables(body, activeVariables);
        }
      }

      const options: RequestInit = {
        method,
        headers: reqHeaders,
      };

      if (['POST', 'PUT', 'PATCH', 'DELETE', 'QUERY'].includes(method) && finalBody) {
        options.body = finalBody;
      }

      const proxyUrl = `/api/requests/proxy/`;
      const accessToken = localStorage.getItem('accessToken');
      const proxyHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (accessToken) {
        proxyHeaders['Authorization'] = `Bearer ${accessToken}`;
      }

      const clampedTimeout = Math.max(100, Math.min(timeoutMs || 10000, 60000));

      const proxyResponse = await fetch(proxyUrl, {
        method: 'POST',
        headers: proxyHeaders,
        body: JSON.stringify({
          url: finalUrl,
          method,
          headers: reqHeaders,
          body: finalBody || null,
          workspace: currentWorkspaceId,
          timeout: clampedTimeout,
        }),
        signal: controller.signal,
      });

      if (!proxyResponse.ok) {
        const errorData = await proxyResponse.json().catch(() => ({}));
        const err = new Error(
          errorData.error || `Proxy server returned status ${proxyResponse.status}`
        );
        (err as { statusCode?: number }).statusCode = proxyResponse.status;
        throw err;
      }

      const res = await proxyResponse.json();

      const duration = Date.now() - startTime;
      const sizeBytes = new Blob([JSON.stringify(res.data)]).size;

      setResponse(res.data);
      setResponseHeaders(res.headers || {});
      setStatusInfo({
        code: res.status || 200,
        time: duration,
        size: sizeBytes,
      });
      saveUrlToHistory(finalUrl);

      if (currentWorkspaceId) {
        useHistoryStore.getState().fetchHistory(currentWorkspaceId);
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.name === 'AbortError') {
        setResponse(
          JSON.stringify(
            {
              error: 'Request canceled',
              message: 'The request was canceled before a response was received.',
            },
            null,
            2
          )
        );
        setStatusInfo(null);
        return;
      }

      console.error(error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      const statusCode =
        error && typeof error === 'object' && 'statusCode' in error
          ? (error as { statusCode?: number }).statusCode || 0
          : 0;

      const isTimeout = statusCode === 504 || errorMessage.toLowerCase().includes('timed out');

      setResponse(
        JSON.stringify(
          {
            error: 'Failed to fetch response.',
            message: errorMessage,
            tip: isTimeout
              ? 'Check your Request Timeout settings under the Settings tab. If the target server is slow or performing heavy processing, you may need to increase the timeout limit.'
              : 'If you are targeting local/private services, remember SSRF limits apply. If backend proxy is not started yet, browser CORS restrictions might block direct requests.',
          },
          null,
          2
        )
      );
      setStatusInfo({
        code: statusCode,
        time: Date.now() - startTime,
        size: 0,
      });
    } finally {
      setLoading(false);
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, [
    environments,
    activeEnvironmentId,
    headers,
    url,
    body,
    method,
    currentWorkspaceId,
    timeoutMs,
    getAuthorizationHeader,
  ]);
  const handleCancel = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleRestoreLastRequest = () => {
    if (!lastRequest) return;

    setMethod(
      lastRequest.method as
        'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'QUERY' | 'HEAD' | 'OPTIONS'
    );
    setUrl(lastRequest.url);
    setQueryParams(parseUrlToParams(lastRequest.url));
    setHeaders(lastRequest.headers);
    setBody(lastRequest.body);
    setShowUrlSuggestions(false);
    setActiveSuggestionIndex(-1);
  };

  const handleImportCurl = (parsed: ParsedCurl) => {
    setMethod(parsed.method);
    setUrl(parsed.url);
    setQueryParams(parseUrlToParams(parsed.url));
    setHeaders(parsed.headers);
    if (parsed.body) {
      setBody(parsed.body);
      setActiveTab('body');
    }
    setShowUrlSuggestions(false);
    setActiveSuggestionIndex(-1);
  };

  const handleResetRequest = () => {
    setShowResetConfirmModal(true);
  };

  const confirmResetRequest = () => {
    setMethod('GET');
    setUrl('');
    setQueryParams([{ key: '', value: '', enabled: true }]);
    setHeaders([{ key: 'Content-Type', value: 'application/json', enabled: true }]);
    setBody('{\n  "name": "Kyreqo Dev",\n  "status": "active"\n}');
    setResponse(null);
    setStatusInfo(null);
    setAuthType('none');
    setAuthBearerToken('');
    setAuthBasicUsername('');
    setAuthBasicPassword('');
    setShowAuthSecret(false);
    setShowUrlSuggestions(false);
    setActiveSuggestionIndex(-1);

    setShowResetConfirmModal(false);
  };

  // Load URL history from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('urlHistory');
    if (saved) {
      try {
        const urls = JSON.parse(saved);
        if (Array.isArray(urls)) {
          // Keep only valid URLs (not empty)
          const validUrls = urls.filter((u: string) => u && u.trim().length > 0);
          localStorage.setItem('urlHistory', JSON.stringify(validUrls));
        }
      } catch {
        // If corrupted, reset
        localStorage.setItem('urlHistory', JSON.stringify([]));
      }
    } else {
      localStorage.setItem('urlHistory', JSON.stringify([]));
    }
  }, []);

  // Abort any in-flight request on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Check and update autocomplete suggestions for environment variables
  const checkEnvAutocomplete = (text: string, cursorIndex: number, field: 'url' | 'body') => {
    const textBeforeCursor = text.substring(0, cursorIndex);
    const lastTrigger = textBeforeCursor.lastIndexOf('{{');
    if (lastTrigger !== -1) {
      const textAfterTrigger = textBeforeCursor.substring(lastTrigger + 2);
      if (!textAfterTrigger.includes('}}')) {
        const activeEnvironment = environments.find(e => e.id === activeEnvironmentId);
        const activeVariables = activeEnvironment
          ? activeEnvironment.variables.filter(v => v.enabled && v.key && v.key.trim() !== '')
          : [];
        const query = textAfterTrigger.toLowerCase();
        const matches = activeVariables
          .map(v => v.key)
          .filter(key => key.toLowerCase().includes(query));

        setEnvSuggestions(matches);
        setShowEnvSuggestions(matches.length > 0);
        setActiveEnvSuggestionIndex(0);
        setEnvAutocompleteField(field);
        setEnvTriggerIndex(lastTrigger);
        return;
      }
    }
    setShowEnvSuggestions(false);
    setEnvAutocompleteField(null);
    setEnvTriggerIndex(-1);
  };

  // Insert selected environment variable at the trigger index
  const insertEnvVariable = (variableName: string, field: 'url' | 'body') => {
    const value = field === 'url' ? url : body;
    const triggerIndex = envTriggerIndex;
    if (triggerIndex === -1) return;

    const activeEl = document.activeElement as HTMLInputElement | HTMLTextAreaElement;
    const cursorPosition = activeEl ? activeEl.selectionStart || value.length : value.length;

    const before = value.substring(0, triggerIndex);
    const after = value.substring(cursorPosition);
    const newValue = `${before}{{${variableName}}}${after}`;

    if (field === 'url') {
      setUrl(newValue);
    } else {
      setBody(newValue);
    }

    setShowEnvSuggestions(false);
    setEnvAutocompleteField(null);
    setEnvTriggerIndex(-1);

    setTimeout(() => {
      if (activeEl) {
        activeEl.focus();
        const newCursorPos = triggerIndex + variableName.length + 4;
        activeEl.setSelectionRange(newCursorPos, newCursorPos);
      }
    }, 0);
  };

  // Save URL to history after successful request
  const saveUrlToHistory = (urlToSave: string) => {
    if (!urlToSave || urlToSave.trim().length === 0) return;

    const saved = localStorage.getItem('urlHistory');
    let urls: string[] = [];
    try {
      urls = saved ? JSON.parse(saved) : [];
    } catch {
      urls = [];
    }

    // Remove duplicate if exists
    urls = urls.filter(u => u !== urlToSave);

    // Add to beginning
    urls.unshift(urlToSave);

    // Keep only last 10
    if (urls.length > 10) {
      urls = urls.slice(0, 10);
    }

    localStorage.setItem('urlHistory', JSON.stringify(urls));
  };

  // Handle URL input change with suggestions
  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setUrl(value);
    setQueryParams(parseUrlToParams(value, queryParams));

    // Check environment variable autocomplete trigger
    checkEnvAutocomplete(value, e.target.selectionStart || 0, 'url');

    // Get suggestions
    const saved = localStorage.getItem('urlHistory');
    let urls: string[] = [];
    try {
      urls = saved ? JSON.parse(saved) : [];
    } catch {
      urls = [];
    }

    // Filter suggestions based on input, suppressing if env autocomplete is active
    const isEnvTriggered =
      value.substring(0, e.target.selectionStart || 0).lastIndexOf('{{') !== -1 &&
      !value
        .substring(
          value.substring(0, e.target.selectionStart || 0).lastIndexOf('{{') + 2,
          e.target.selectionStart || 0
        )
        .includes('}}');

    if (isEnvTriggered) {
      setShowUrlSuggestions(false);
    } else {
      const filtered = value.trim()
        ? urls.filter(u => u.toLowerCase().includes(value.toLowerCase()))
        : urls;

      setUrlSuggestions(filtered);
      setShowUrlSuggestions(filtered.length > 0);
    }
    setActiveSuggestionIndex(-1);
  };

  // Handle suggestion click
  const handleSuggestionClick = (suggestion: string) => {
    setUrl(suggestion);
    setQueryParams(parseUrlToParams(suggestion));
    setShowUrlSuggestions(false);
    setActiveSuggestionIndex(-1);
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        if (requestType === 'http') {
          event.preventDefault();
          if (!loading) {
            handleSend();
          }
        }
      }

      const activeEl = document.activeElement;
      const isInputFocused =
        activeEl &&
        (activeEl.tagName === 'INPUT' ||
          activeEl.tagName === 'TEXTAREA' ||
          activeEl.getAttribute('contenteditable') === 'true');

      if (event.key === '?' && !isInputFocused) {
        event.preventDefault();
        setShowKeyboardShortcuts(true);
      }

      if (event.key === 'Escape' && showKeyboardShortcuts) {
        event.preventDefault();
        setShowKeyboardShortcuts(false);
      }

      if ((event.key === 'h' || event.key === 'H') && !isInputFocused) {
        event.preventDefault();
        setActiveSidebarTab(prev => (prev === 'history' ? 'collections' : 'history'));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [loading, handleSend, requestType, showKeyboardShortcuts]);

  // Check if onboarding should show on first login
  useEffect(() => {
    if (user) {
      syncFromUser(user);
      if (!user.has_completed_onboarding) {
        openWizard();
      }
    }
  }, [user, syncFromUser, openWizard]);

  return (
    <div className="flex flex-col h-screen w-screen bg-[#09090b] text-[#fafafa] font-sans selection:bg-indigo-500/30 overflow-hidden">
      {}
      <header className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 px-6 py-4 bg-[#0d0d11] border-b border-[#1f1f29] shadow-sm select-none">
        <div className="flex items-center justify-between md:justify-start gap-3">
          <div
            className={`flex items-center gap-3 ${isChristmasSeason() ? 'cursor-pointer' : ''}`}
            onClick={() => {
              if (isChristmasSeason()) triggerChristmasConfetti();
            }}
            title={isChristmasSeason() ? 'Happy Holidays! Click for festive confetti' : undefined}
          >
            <div className="relative h-9 w-9 bg-gradient-to-tr from-indigo-500 to-violet-600 rounded-lg flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <Send className="h-5 w-5 text-white transform -rotate-45" />
              {isChristmasSeason() && (
                <svg
                  viewBox="0 0 32 32"
                  className="absolute -top-3 -right-2.5 h-6 w-6 rotate-12 pointer-events-none drop-shadow"
                  aria-hidden="true"
                >
                  <path d="M6 21 C8 9, 18 4, 27 11 L21 21 Z" fill="#ef4444" />
                  <circle cx="27" cy="11" r="3" fill="#ffffff" />
                  <rect x="4" y="19" width="19" height="4.5" rx="2.2" fill="#ffffff" />
                </svg>
              )}
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                Kyreqo
              </h1>
              <p className="text-[10px] text-zinc-500 font-medium">MODERN API WORKGROUND</p>
            </div>
          </div>
          {currentWorkspaceId && (
            <div className="md:ml-4">
              <EnvironmentSelector workspaceId={currentWorkspaceId} />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between md:justify-end gap-3 md:gap-4">
          <div className="flex items-center gap-2 px-3 py-1 bg-indigo-500/10 border border-indigo-500/20 rounded-full text-indigo-400 text-xs font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400 animate-ping"></span>
            {user ? `${user.first_name || 'User'}'s Sandbox` : 'Guest Sandbox'}
          </div>
          <div className="flex items-center gap-2 text-xs text-zinc-400 hover:text-white cursor-pointer transition">
            <Shield className="h-4 w-4 text-emerald-500" />
            <span>SSRF Protection Engaged</span>
          </div>
          <button
            type="button"
            onClick={() => setShowKeyboardShortcuts(true)}
            title="Keyboard shortcuts (?)"
            aria-label="Show keyboard shortcuts"
            className="flex items-center gap-2 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-full text-xs font-medium text-zinc-400 hover:text-white hover:border-zinc-700 transition"
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Shortcuts</span>
            <kbd className="text-[9px] text-zinc-500">?</kbd>
          </button>
        </div>
      </header>

      {}
      <main className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
        {}
        <aside className="w-full lg:w-64 bg-[#0c0c10] border-b lg:border-b-0 lg:border-r border-[#1f1f29] p-4 flex flex-col gap-4 flex-shrink-0">
          <div>
            <h3 className="text-xs font-bold text-zinc-400 tracking-wider uppercase mb-2">
              Workspace
            </h3>
            <WorkspaceSwitcher />
          </div>

          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex border-b border-zinc-800 mb-2">
              <button
                className={`flex-1 py-1.5 text-xs font-semibold transition ${
                  activeSidebarTab === 'collections'
                    ? 'text-indigo-400 border-b-2 border-indigo-500'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                onClick={() => setActiveSidebarTab('collections')}
              >
                Collections
              </button>
              <button
                className={`flex-1 py-1.5 text-xs font-semibold transition ${
                  activeSidebarTab === 'history'
                    ? 'text-indigo-400 border-b-2 border-indigo-500'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
                onClick={() => setActiveSidebarTab('history')}
              >
                History
              </button>
            </div>

            {activeSidebarTab === 'collections' ? (
              <CollectionsExplorer
                workspaceId={currentWorkspaceId || ''}
                onSelectRequest={req => {
                  setUrl(req.url);
                  setQueryParams(parseUrlToParams(req.url));
                  setMethod(
                    req.method as
                      'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'QUERY' | 'HEAD' | 'OPTIONS'
                  );
                  const reqHeaders: RequestHeader[] = Object.entries(req.headers || {}).map(
                    ([key, value]) => ({
                      key,
                      value: String(value),
                      enabled: true,
                    })
                  );
                  if (reqHeaders.length === 0) {
                    reqHeaders.push({ key: '', value: '', enabled: true });
                  }
                  setHeaders(reqHeaders);
                  setBody(
                    typeof req.body === 'string'
                      ? req.body
                      : JSON.stringify(req.body, null, 2) || ''
                  );
                }}
              />
            ) : (
              <HistorySidebar
                workspaceId={currentWorkspaceId || ''}
                onSelectHistory={handleHistorySelect}
              />
            )}
          </div>

          <div className="pt-4 border-t border-zinc-800 flex flex-col gap-2">
            {user ? (
              <>
                <div className="flex items-center gap-3 p-2 bg-zinc-900/40 border border-zinc-800/80 rounded-xl mb-1">
                  <div className="h-9 w-9 rounded-lg overflow-hidden border border-zinc-800 bg-zinc-900 flex-shrink-0">
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt="User Avatar"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full bg-indigo-600/20 text-indigo-400 flex items-center justify-center font-bold text-xs">
                        {user.first_name?.[0]?.toUpperCase() || user.email[0].toUpperCase()}
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-zinc-200 truncate">
                      {user.first_name} {user.last_name}
                    </p>
                    <p className="text-[9px] text-zinc-500 truncate">{user.email}</p>
                  </div>
                  <div className="relative">
                    <Settings
                      className="cursor-pointer text-zinc-400 hover:text-zinc-200 transition"
                      onClick={() => {
                        setEditProfile(!editProfile);
                      }}
                    />
                    {editProfile && (
                      <div
                        onClick={() => {
                          setFirstName(user?.first_name ?? '');
                          setLastName(user?.last_name ?? '');
                          setAvatar(user?.avatar ?? '');
                          setCustomAvatar('');
                          clearError();

                          setEditProfile(false);
                          setShowProfileUpdateModal(true);
                        }}
                        className="absolute h-12 flex justify-center items-center w-24 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white text-xs font-bold transition-all cursor-pointer rounded-lg bottom-8 right-0 z-50 shadow-lg"
                      >
                        Edit Profile
                      </div>
                    )}
                    {showProfileUpdateModal && (
                      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl">
                          <h3 className="text-lg font-medium text-white mb-4">Edit Profile</h3>

                          {error && (
                            <div className="text-xs text-rose-500 bg-rose-500/10 border border-rose-500/20 rounded-lg p-2.5 mb-4 whitespace-pre-line">
                              {formatProfileError(error)}
                            </div>
                          )}

                          <form onSubmit={handleProfileUpdateChanges} className="space-y-4">
                            <div>
                              <label className="block text-xs text-zinc-400 mb-1">First Name</label>
                              <input
                                type="text"
                                value={firstName}
                                onChange={e => setFirstName(e.target.value)}
                                placeholder="John"
                                className="w-full px-3 py-2 bg-zinc-950 text-white rounded border border-zinc-800 focus:outline-none focus:border-zinc-700 transition"
                                autoFocus
                              />
                            </div>

                            <div>
                              <label className="block text-xs text-zinc-400 mb-1">Last Name</label>
                              <input
                                type="text"
                                value={lastName}
                                onChange={e => setLastName(e.target.value)}
                                placeholder="Doe"
                                className="w-full px-3 py-2 bg-zinc-950 text-white rounded border border-zinc-800 focus:outline-none focus:border-zinc-700 transition"
                              />
                            </div>
                            <div className="flex flex-col gap-2 mt-1">
                              <label className="text-[11px] font-bold text-zinc-400 tracking-wider uppercase">
                                Profile Avatar
                              </label>

                              <div className="flex gap-3 justify-between items-center bg-zinc-900/40 border border-zinc-800/80 rounded-xl p-3">
                                <div className="flex gap-2">
                                  {PRESET_AVATARS.map(av => (
                                    <button
                                      key={av.name}
                                      type="button"
                                      onClick={() => {
                                        setAvatar(av.url);
                                        setCustomAvatar('');
                                      }}
                                      className={`h-11 w-11 rounded-lg border overflow-hidden p-0.5 transition cursor-pointer bg-zinc-900
                      ${avatar === av.url && !customAvatar ? 'border-indigo-500 ring-1 ring-indigo-500' : 'border-zinc-800 hover:border-zinc-700'}
                    `}
                                    >
                                      <img
                                        src={av.url}
                                        alt={av.name}
                                        className="h-full w-full object-cover rounded"
                                      />
                                    </button>
                                  ))}
                                </div>
                                <div className="text-[10px] text-zinc-500 font-medium select-none">
                                  PICK A PRESET
                                </div>
                              </div>

                              <div className="relative mt-1">
                                <ImageIcon className="absolute left-3.5 top-3.5 h-4.5 w-4.5 text-zinc-500" />
                                <input
                                  type="url"
                                  value={customAvatar}
                                  onChange={e => setCustomAvatar(e.target.value)}
                                  placeholder="Or paste a custom avatar image URL"
                                  className="w-full pl-11 pr-4 py-3 bg-zinc-900/60 border border-zinc-800 rounded-xl text-sm text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-zinc-700 transition"
                                />
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                              <button
                                className="px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white transition"
                                type="button"
                                onClick={() => {
                                  setShowProfileUpdateModal(false);
                                  clearError();
                                }}
                              >
                                Cancel
                              </button>
                              <button
                                className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded transition disabled:opacity-50"
                                type="submit"
                                disabled={isLoading}
                              >
                                {isLoading ? 'Saving...' : 'Save Changes'}
                              </button>
                            </div>
                          </form>

                          <div className="pt-4 border-t border-zinc-800 mt-4">
                            <TwoFactorSettings
                              isEnabled={!!user?.two_factor_enabled}
                              onStatusChange={loadProfile}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                {(user.is_staff || user.is_superuser) && (
                  <Link
                    to="/admin"
                    className="w-full py-2 bg-indigo-600/10 hover:bg-indigo-600/20 border border-indigo-500/20 text-indigo-400 hover:text-indigo-300 text-xs font-bold rounded-lg transition-all text-center"
                  >
                    Admin Console
                  </Link>
                )}

                <button
                  onClick={logout}
                  className="w-full py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white text-xs font-bold rounded-lg transition-all cursor-pointer"
                >
                  Log Out
                </button>
              </>
            ) : (
              <Link
                to="/login"
                className="w-full py-2 text-center bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-bold rounded-lg transition-all shadow-md shadow-indigo-500/10"
              >
                Sign In to Save
              </Link>
            )}
            <Link
              to="/privacy"
              className="text-[10px] text-zinc-500 hover:text-zinc-300 text-center transition py-1 select-none"
            >
              Privacy Policy
            </Link>
          </div>
        </aside>

        {}
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex items-center gap-1 px-4 pt-3 pb-0 bg-[#0a0a0e] border-b border-[#1f1f29]">
            <button
              onClick={() => setRequestType('http')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-t-lg transition border-t border-x ${
                requestType === 'http'
                  ? 'bg-[#0c0c10] text-indigo-400 border-[#1f1f29] border-b-transparent'
                  : 'bg-transparent text-zinc-400 border-transparent hover:text-zinc-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              HTTP (REST)
            </button>
            <button
              onClick={() => setRequestType('websocket')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-t-lg transition border-t border-x ${
                requestType === 'websocket'
                  ? 'bg-[#0c0c10] text-cyan-400 border-[#1f1f29] border-b-transparent'
                  : 'bg-transparent text-zinc-400 border-transparent hover:text-zinc-200'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              WebSocket
            </button>
            <button
              onClick={() => setRequestType('graphql')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-t-lg transition border-t border-x ${
                requestType === 'graphql'
                  ? 'bg-[#0c0c10] text-pink-400 border-[#1f1f29] border-b-transparent'
                  : 'bg-transparent text-zinc-400 border-transparent hover:text-zinc-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              GraphQL
            </button>
          </div>

          <div
            className={`flex-1 overflow-hidden ${requestType === 'websocket' ? 'flex flex-col' : 'hidden'}`}
          >
            <WebSocketPanel />
          </div>
          <div
            className={`flex-1 overflow-hidden ${requestType === 'graphql' ? 'flex flex-col' : 'hidden'}`}
          >
            <GraphQLPanel />
          </div>
          <div
            className={`flex-1 flex-col min-w-0 min-h-0 overflow-y-auto ${requestType === 'http' ? 'flex' : 'hidden'}`}
          >
            <div className="p-4 bg-[#0a0a0e] border-b border-[#1f1f29] flex flex-col gap-3">
              {}
              <div className="flex flex-col md:flex-row gap-2">
                <div className="flex flex-1 gap-2 min-w-0">
                  <select
                    value={method}
                    onChange={e =>
                      setMethod(
                        e.target.value as
                          'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'QUERY' | 'HEAD' | 'OPTIONS'
                      )
                    }
                    className={`px-3.5 py-2.5 rounded-lg border font-bold text-sm bg-zinc-900 transition-colors focus:outline-none focus:ring-1 focus:ring-indigo-500 w-24 flex-shrink-0
                        ${method === 'GET' ? 'text-emerald-400 border-emerald-500/20' : ''}
                        ${method === 'POST' ? 'text-amber-400 border-amber-500/20' : ''}
                        ${method === 'PUT' ? 'text-indigo-400 border-indigo-500/20' : ''}
                        ${method === 'PATCH' ? 'text-sky-400 border-sky-500/20' : ''}
                        ${method === 'DELETE' ? 'text-rose-400 border-rose-500/20' : ''}
                        ${method === 'QUERY' ? 'text-purple-400 border-purple-500/20' : ''}
                        ${method === 'HEAD' ? 'text-teal-400 border-teal-500/20' : ''}
                        ${method === 'OPTIONS' ? 'text-gray-400 border-gray-500/20' : ''}
                      `}
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                    <option value="QUERY">QUERY</option>
                    <option value="HEAD">HEAD</option>
                    <option value="OPTIONS">OPTIONS</option>
                  </select>

                  <div className="flex-1 relative min-w-0">
                    <input
                      type="text"
                      value={url}
                      onChange={handleUrlChange}
                      onFocus={() => {
                        const saved = localStorage.getItem('urlHistory');
                        let urls: string[] = [];
                        try {
                          urls = saved ? JSON.parse(saved) : [];
                        } catch {
                          urls = [];
                        }
                        const filtered = url.trim()
                          ? urls.filter(u => u.toLowerCase().includes(url.toLowerCase()))
                          : urls;
                        setUrlSuggestions(filtered);
                        setShowUrlSuggestions(filtered.length > 0);
                      }}
                      onKeyDown={e => {
                        if (
                          showEnvSuggestions &&
                          envAutocompleteField === 'url' &&
                          envSuggestions.length > 0
                        ) {
                          if (e.key === 'ArrowDown' || e.key === 'PageDown') {
                            e.preventDefault();
                            setActiveEnvSuggestionIndex(prev =>
                              prev < envSuggestions.length - 1 ? prev + 1 : 0
                            );
                            return;
                          }
                          if (e.key === 'ArrowUp' || e.key === 'PageUp') {
                            e.preventDefault();
                            setActiveEnvSuggestionIndex(prev =>
                              prev > 0 ? prev - 1 : envSuggestions.length - 1
                            );
                            return;
                          }
                          if (e.key === 'Enter' || e.key === 'Tab') {
                            e.preventDefault();
                            if (
                              activeEnvSuggestionIndex >= 0 &&
                              activeEnvSuggestionIndex < envSuggestions.length
                            ) {
                              insertEnvVariable(envSuggestions[activeEnvSuggestionIndex], 'url');
                            }
                            return;
                          }
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setShowEnvSuggestions(false);
                            setActiveEnvSuggestionIndex(-1);
                            return;
                          }
                        }

                        if (showUrlSuggestions && urlSuggestions.length > 0) {
                          if (e.key === 'ArrowDown' || e.key === 'PageDown') {
                            e.preventDefault();
                            setActiveSuggestionIndex(prev =>
                              prev < urlSuggestions.length - 1 ? prev + 1 : 0
                            );
                            return;
                          }
                          if (e.key === 'ArrowUp' || e.key === 'PageUp') {
                            e.preventDefault();
                            setActiveSuggestionIndex(prev =>
                              prev > 0 ? prev - 1 : urlSuggestions.length - 1
                            );
                            return;
                          }
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (
                              activeSuggestionIndex >= 0 &&
                              activeSuggestionIndex < urlSuggestions.length
                            ) {
                              handleSuggestionClick(urlSuggestions[activeSuggestionIndex]);
                            } else {
                              if (!loading) {
                                handleSend();
                              }
                            }
                            return;
                          }
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setShowUrlSuggestions(false);
                            setActiveSuggestionIndex(-1);
                            return;
                          }
                        } else {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!loading) {
                              handleSend();
                            }
                          }
                        }
                      }}
                      onKeyUp={e => {
                        if (!['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Tab'].includes(e.key)) {
                          const target = e.target as HTMLInputElement;
                          checkEnvAutocomplete(target.value, target.selectionStart || 0, 'url');
                        }
                      }}
                      onClick={e => {
                        const target = e.target as HTMLInputElement;
                        checkEnvAutocomplete(target.value, target.selectionStart || 0, 'url');
                      }}
                      onBlur={() => {
                        setTimeout(() => {
                          setShowUrlSuggestions(false);
                          setShowEnvSuggestions(false);
                        }, 200);
                      }}
                      placeholder="https://api.example.com/endpoint"
                      className="w-full pl-4 pr-10 py-2.5 bg-zinc-900 border border-zinc-800 rounded-lg text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-700 transition"
                    />
                    {url && (
                      <button
                        type="button"
                        onClick={() => {
                          setUrl('');
                          setQueryParams([{ key: '', value: '', enabled: true }]);
                          const saved = localStorage.getItem('urlHistory');
                          let urls: string[] = [];
                          try {
                            urls = saved ? JSON.parse(saved) : [];
                          } catch {
                            urls = [];
                          }
                          setUrlSuggestions(urls);
                          setShowUrlSuggestions(urls.length > 0);
                          setActiveSuggestionIndex(-1);
                        }}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition p-1"
                        title="Clear URL"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    {showUrlSuggestions && urlSuggestions.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-1 bg-zinc-900 border border-zinc-800 rounded-lg shadow-xl overflow-hidden z-50 max-h-48 overflow-y-auto">
                        {urlSuggestions.map((suggestion, index) => (
                          <div
                            key={index}
                            className={`px-4 py-2 cursor-pointer text-sm transition ${
                              index === activeSuggestionIndex
                                ? 'bg-indigo-600/40 text-zinc-100 font-medium'
                                : 'hover:bg-zinc-800 text-zinc-300'
                            }`}
                            onMouseDown={() => handleSuggestionClick(suggestion)}
                            onMouseEnter={() => setActiveSuggestionIndex(index)}
                          >
                            {suggestion}
                          </div>
                        ))}
                      </div>
                    )}
                    {showEnvSuggestions &&
                      envAutocompleteField === 'url' &&
                      envSuggestions.length > 0 && (
                        <div className="absolute top-full left-0 right-0 mt-1 bg-zinc-950 border border-zinc-800 rounded-lg shadow-2xl overflow-hidden z-50 max-h-48 overflow-y-auto">
                          <div className="px-3 py-1.5 border-b border-zinc-900 bg-zinc-900/30 text-[10px] font-bold text-zinc-500 tracking-wider uppercase font-sans">
                            Environment Variables (
                            {environments.find(e => e.id === activeEnvironmentId)?.name ||
                              'No Active Env'}
                            )
                          </div>
                          {envSuggestions.map((suggestion, index) => (
                            <div
                              key={index}
                              className={`px-4 py-2 cursor-pointer text-xs font-mono transition flex items-center justify-between ${
                                index === activeEnvSuggestionIndex
                                  ? 'bg-indigo-600/40 text-zinc-100 font-medium'
                                  : 'hover:bg-zinc-900 text-zinc-300'
                              }`}
                              onMouseDown={() => insertEnvVariable(suggestion, 'url')}
                              onMouseEnter={() => setActiveEnvSuggestionIndex(index)}
                            >
                              <span>{`{{${suggestion}}}`}</span>
                              <span className="text-[10px] text-zinc-500 font-sans">
                                {environments
                                  .find(e => e.id === activeEnvironmentId)
                                  ?.variables.find(v => v.key === suggestion)?.value || ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                  <button
                    type="button"
                    onClick={() => setShowImportCurlModal(true)}
                    className="flex-1 md:flex-none justify-center px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg transition flex items-center gap-1.5 text-sm font-medium flex-shrink-0 cursor-pointer"
                    title="Import request from cURL command"
                  >
                    <Terminal className="h-4 w-4 text-indigo-400" />
                    <span className="hidden sm:inline">Import</span> cURL
                  </button>
                  {lastRequest && (
                    <button
                      onClick={handleRestoreLastRequest}
                      className="flex-1 md:flex-none justify-center px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg transition flex items-center gap-1 text-sm font-medium flex-shrink-0"
                      title="Restore last request"
                    >
                      ↺ Restore
                    </button>
                  )}
                  <button
                    onClick={handleResetRequest}
                    className="flex-1 md:flex-none justify-center px-3 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded-lg transition flex items-center gap-1 text-sm font-medium flex-shrink-0 cursor-pointer"
                    title="Reset request to default"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Reset
                  </button>
                  {loading ? (
                    <button
                      onClick={handleCancel}
                      className="flex-[2] md:flex-none justify-center px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg flex items-center gap-2 text-sm font-semibold transition shadow-md shadow-rose-600/10 cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                      Cancel
                    </button>
                  ) : (
                    <button
                      onClick={handleSend}
                      className="flex-[2] md:flex-none justify-center px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg flex items-center gap-2 text-sm font-semibold transition shadow-md shadow-indigo-600/10 cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Send
                    </button>
                  )}
                  {user && (
                    <button
                      onClick={() => {
                        if (collections.length > 0) {
                          setSaveCollectionId(collections[0].id);
                        }
                        setShowSaveRequestModal(true);
                      }}
                      className="flex-1 md:flex-none justify-center px-5 py-2.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-300 hover:text-white rounded-lg flex items-center gap-2 text-sm font-semibold transition cursor-pointer flex-shrink-0"
                    >
                      <Folder className="h-4 w-4" />
                      Save
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowBenchmarkModal(true)}
                    className="flex-1 md:flex-none justify-center px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-400 hover:text-amber-300 rounded-lg flex items-center gap-2 text-sm font-semibold transition cursor-pointer flex-shrink-0"
                    title="Run API Performance & Latency Benchmark"
                  >
                    <Zap className="h-4 w-4" />
                    Benchmark
                  </button>
                </div>
              </div>

              {}
              <div className="flex border-b border-zinc-800 text-xs">
                <button
                  onClick={() => setActiveTab('headers')}
                  className={`py-2 px-4 font-semibold border-b-2 transition ${activeTab === 'headers' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                >
                  Headers ({headers.filter(h => h.key).length})
                </button>
                <button
                  onClick={() => setActiveTab('body')}
                  className={`py-2 px-4 font-semibold border-b-2 transition ${activeTab === 'body' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                >
                  Body
                </button>
                <button
                  onClick={() => setActiveTab('params')}
                  className={`py-2 px-4 font-semibold border-b-2 transition ${activeTab === 'params' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                >
                  Params ({queryParams.filter(p => p.key).length})
                </button>
                <button
                  onClick={() => setActiveTab('auth')}
                  className={`py-2 px-4 font-semibold border-b-2 transition flex items-center gap-1.5 ${activeTab === 'auth' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                >
                  Auth
                  {authType !== 'none' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  )}
                </button>
                <button
                  onClick={() => setActiveTab('settings')}
                  className={`py-2 px-4 font-semibold border-b-2 transition ${activeTab === 'settings' ? 'border-indigo-500 text-indigo-400' : 'border-transparent text-zinc-400 hover:text-zinc-200'}`}
                >
                  Settings
                </button>
              </div>
            </div>

            {}
            <div className="flex-1 flex flex-col md:flex-row min-h-0 bg-[#08080b]">
              {}
              <div className="flex-1 border-r border-[#1f1f29] p-4 flex flex-col min-h-0 min-w-0">
                {activeTab === 'headers' && (
                  <div className="flex-1 flex flex-col min-h-0 gap-2">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-semibold text-zinc-400">Request Headers</span>
                      <button
                        onClick={addHeader}
                        className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                      >
                        + Add Header
                      </button>
                    </div>

                    {/* Datalist definitions */}
                    <datalist id="header-keys">
                      {COMMON_HEADER_KEYS.map(key => (
                        <option key={key} value={key} />
                      ))}
                    </datalist>

                    <datalist id="header-values">
                      {COMMON_HEADER_VALUES.map(val => (
                        <option key={val} value={val} />
                      ))}
                    </datalist>

                    <div className="flex-1 overflow-y-auto flex flex-col gap-2">
                      {headers.map((h, idx) => (
                        <div key={idx} className="flex gap-2 items-center w-full">
                          <input
                            type="checkbox"
                            checked={h.enabled}
                            onChange={e => updateHeader(idx, 'enabled', e.target.checked)}
                            className="rounded border-zinc-700 bg-zinc-900 text-indigo-500 focus:ring-indigo-500 h-4 w-4 flex-shrink-0"
                          />
                          <input
                            type="text"
                            value={h.key}
                            onChange={e => updateHeader(idx, 'key', e.target.value)}
                            placeholder="Header Key"
                            list="header-keys"
                            className="flex-1 min-w-0 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded text-xs text-zinc-200 focus:outline-none focus:border-zinc-700"
                          />
                          <input
                            type="text"
                            value={h.value}
                            onChange={e => updateHeader(idx, 'value', e.target.value)}
                            placeholder="Value"
                            list="header-values"
                            className="flex-1 min-w-0 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded text-xs text-zinc-200 focus:outline-none focus:border-zinc-700"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'body' && (
                  <div className="flex-1 flex flex-col min-h-0 gap-2 relative">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-semibold text-zinc-400">JSON Payload</span>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handlePrettifyJson}
                          className="text-[10px] px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition flex items-center gap-1"
                          title="Prettify JSON"
                        >
                          <Sparkles className="h-3 w-3" />
                          Prettify
                        </button>
                        <span className="text-[10px] text-zinc-500">raw (application/json)</span>
                      </div>
                    </div>
                    {prettifyError && (
                      <div className="flex items-center gap-1 text-amber-400 text-xs bg-amber-400/10 border border-amber-400/20 rounded px-2 py-1">
                        <AlertCircle className="h-3 w-3" />
                        {prettifyError}
                      </div>
                    )}
                    {method !== 'GET' && method !== 'HEAD' && (
                      <textarea
                        value={body}
                        onChange={e => {
                          const val = e.target.value;
                          setBody(val);
                          setPrettifyError(null);
                          checkEnvAutocomplete(val, e.target.selectionStart || 0, 'body');
                        }}
                        onKeyUp={e => {
                          if (!['ArrowUp', 'ArrowDown', 'Enter', 'Escape', 'Tab'].includes(e.key)) {
                            const target = e.target as HTMLTextAreaElement;
                            checkEnvAutocomplete(target.value, target.selectionStart || 0, 'body');
                          }
                        }}
                        onClick={e => {
                          const target = e.target as HTMLTextAreaElement;
                          checkEnvAutocomplete(target.value, target.selectionStart || 0, 'body');
                        }}
                        onKeyDown={e => {
                          if (
                            showEnvSuggestions &&
                            envAutocompleteField === 'body' &&
                            envSuggestions.length > 0
                          ) {
                            if (e.key === 'ArrowDown' || e.key === 'PageDown') {
                              e.preventDefault();
                              setActiveEnvSuggestionIndex(prev =>
                                prev < envSuggestions.length - 1 ? prev + 1 : 0
                              );
                              return;
                            }
                            if (e.key === 'ArrowUp' || e.key === 'PageUp') {
                              e.preventDefault();
                              setActiveEnvSuggestionIndex(prev =>
                                prev > 0 ? prev - 1 : envSuggestions.length - 1
                              );
                              return;
                            }
                            if (e.key === 'Enter' || e.key === 'Tab') {
                              e.preventDefault();
                              if (
                                activeEnvSuggestionIndex >= 0 &&
                                activeEnvSuggestionIndex < envSuggestions.length
                              ) {
                                insertEnvVariable(envSuggestions[activeEnvSuggestionIndex], 'body');
                              }
                              return;
                            }
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              setShowEnvSuggestions(false);
                              setActiveEnvSuggestionIndex(-1);
                              return;
                            }
                          }
                        }}
                        onBlur={() => {
                          setTimeout(() => {
                            setShowEnvSuggestions(false);
                          }, 200);
                        }}
                        className="flex-1 p-3 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-300 focus:outline-none focus:border-zinc-700 resize-none leading-relaxed"
                      />
                    )}
                    {showEnvSuggestions &&
                      envAutocompleteField === 'body' &&
                      envSuggestions.length > 0 && (
                        <div className="absolute top-12 left-4 right-4 bg-zinc-950 border border-zinc-800 rounded-lg shadow-2xl overflow-hidden z-50 max-h-48 overflow-y-auto">
                          <div className="px-3 py-1.5 border-b border-zinc-900 bg-zinc-900/30 text-[10px] font-bold text-zinc-500 tracking-wider uppercase font-sans">
                            Environment Variables (
                            {environments.find(e => e.id === activeEnvironmentId)?.name ||
                              'No Active Env'}
                            )
                          </div>
                          {envSuggestions.map((suggestion, index) => (
                            <div
                              key={index}
                              className={`px-4 py-2 cursor-pointer text-xs font-mono transition flex items-center justify-between ${
                                index === activeEnvSuggestionIndex
                                  ? 'bg-indigo-600/40 text-zinc-100 font-medium'
                                  : 'hover:bg-zinc-900 text-zinc-300'
                              }`}
                              onMouseDown={() => insertEnvVariable(suggestion, 'body')}
                              onMouseEnter={() => setActiveEnvSuggestionIndex(index)}
                            >
                              <span>{`{{${suggestion}}}`}</span>
                              <span className="text-[10px] text-zinc-500 truncate max-w-[200px] font-sans">
                                {environments
                                  .find(e => e.id === activeEnvironmentId)
                                  ?.variables.find(v => v.key === suggestion)?.value || ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                )}

                {activeTab === 'params' && (
                  <div className="flex-1 flex flex-col min-h-0 gap-2">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-xs font-semibold text-zinc-400">Query Parameters</span>
                      <button
                        onClick={addQueryParam}
                        className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                      >
                        + Add Param
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto flex flex-col gap-2">
                      {queryParams.map((p, idx) => (
                        <div key={idx} className="flex gap-2 items-center w-full">
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={e => updateQueryParam(idx, 'enabled', e.target.checked)}
                            className="rounded border-zinc-700 bg-zinc-900 text-indigo-500 focus:ring-indigo-500 h-4 w-4 flex-shrink-0"
                          />
                          <input
                            type="text"
                            value={p.key}
                            onChange={e => updateQueryParam(idx, 'key', e.target.value)}
                            placeholder="Param Key"
                            className="flex-1 min-w-0 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded text-xs text-zinc-200 focus:outline-none focus:border-zinc-700"
                          />
                          <input
                            type="text"
                            value={p.value}
                            onChange={e => updateQueryParam(idx, 'value', e.target.value)}
                            placeholder="Value"
                            className="flex-1 min-w-0 px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded text-xs text-zinc-200 focus:outline-none focus:border-zinc-700"
                          />
                          <button
                            type="button"
                            onClick={() => removeQueryParam(idx)}
                            className="text-zinc-500 hover:text-rose-400 transition flex-shrink-0 p-1"
                            title="Remove parameter"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTab === 'auth' && (
                  <div className="flex-1 flex flex-col min-h-0 gap-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
                          <Key className="h-3.5 w-3.5 text-indigo-400" />
                          Authorization
                        </span>
                        <p className="text-[10px] text-zinc-500">
                          Automatically attaches the Authorization header unless manually overridden
                          in Headers.
                        </p>
                      </div>
                      <select
                        aria-label="Auth Type"
                        value={authType}
                        onChange={e => {
                          setAuthType(e.target.value as 'none' | 'bearer' | 'basic');
                          setShowAuthSecret(false);
                        }}
                        className="px-3 py-1.5 bg-zinc-900 border border-zinc-800 rounded-lg text-xs text-zinc-200 focus:outline-none focus:border-indigo-500 w-full sm:w-44"
                      >
                        <option value="none">No Auth</option>
                        <option value="bearer">Bearer Token</option>
                        <option value="basic">Basic Auth</option>
                      </select>
                    </div>

                    {authType === 'none' && (
                      <div className="bg-zinc-900/30 border border-zinc-800/80 rounded-xl p-4 text-xs text-zinc-500">
                        This request does not use any authorization. Select{' '}
                        <span className="text-zinc-300 font-medium">Bearer Token</span> or{' '}
                        <span className="text-zinc-300 font-medium">Basic Auth</span> above to
                        configure credentials.
                      </div>
                    )}

                    {authType === 'bearer' && (
                      <div className="flex flex-col gap-3 max-w-lg bg-zinc-900/30 p-4 border border-zinc-800/80 rounded-xl">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-medium text-zinc-300">Token</label>
                          <div className="relative">
                            <input
                              type={showAuthSecret ? 'text' : 'password'}
                              value={authBearerToken}
                              onChange={e => setAuthBearerToken(e.target.value)}
                              placeholder="Enter bearer token or {{ACCESS_TOKEN}}"
                              className="w-full pl-3 pr-9 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowAuthSecret(prev => !prev)}
                              aria-label={showAuthSecret ? 'Hide token' : 'Show token'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition"
                            >
                              {showAuthSecret ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                          <span className="text-[10px] text-zinc-500">
                            Sent as{' '}
                            <code className="text-zinc-400">
                              Authorization: Bearer &lt;token&gt;
                            </code>
                          </span>
                        </div>
                      </div>
                    )}

                    {authType === 'basic' && (
                      <div className="flex flex-col gap-3 max-w-lg bg-zinc-900/30 p-4 border border-zinc-800/80 rounded-xl">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-medium text-zinc-300">Username</label>
                          <input
                            type="text"
                            value={authBasicUsername}
                            onChange={e => setAuthBasicUsername(e.target.value)}
                            placeholder="Username or {{USERNAME}}"
                            className="w-full px-3 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <div className="flex flex-col gap-1.5">
                          <label className="text-xs font-medium text-zinc-300">Password</label>
                          <div className="relative">
                            <input
                              type={showAuthSecret ? 'text' : 'password'}
                              value={authBasicPassword}
                              onChange={e => setAuthBasicPassword(e.target.value)}
                              placeholder="Password or {{PASSWORD}}"
                              className="w-full pl-3 pr-9 py-2 bg-zinc-900 border border-zinc-800 rounded-lg text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                            />
                            <button
                              type="button"
                              onClick={() => setShowAuthSecret(prev => !prev)}
                              aria-label={showAuthSecret ? 'Hide password' : 'Show password'}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition"
                            >
                              {showAuthSecret ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                          <span className="text-[10px] text-zinc-500">
                            Automatically Base64-encoded and sent as{' '}
                            <code className="text-zinc-400">
                              Authorization: Basic &lt;credentials&gt;
                            </code>
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'settings' && (
                  <div className="flex-1 flex flex-col min-h-0 gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs font-semibold text-zinc-400">Request Settings</span>
                      <p className="text-[10px] text-zinc-500">
                        Configure client behavior for this request.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 max-w-md bg-zinc-900/30 p-4 border border-zinc-800/80 rounded-xl">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex flex-col">
                          <label className="text-xs font-medium text-zinc-300">
                            Request Timeout (ms)
                          </label>
                          <span className="text-[10px] text-zinc-500">
                            Range: 100ms - 60,000ms (1 min)
                          </span>
                        </div>
                        <input
                          type="number"
                          min={100}
                          max={60000}
                          value={timeoutMs}
                          onChange={e => {
                            const val = Number(e.target.value);
                            setTimeoutMs(val);
                          }}
                          onBlur={() => {
                            if (isNaN(timeoutMs) || timeoutMs < 100) {
                              setTimeoutMs(100);
                            } else if (timeoutMs > 60000) {
                              setTimeoutMs(60000);
                            }
                          }}
                          className="w-28 px-3 py-1.5 bg-zinc-950 border border-zinc-800 rounded text-xs text-zinc-200 focus:outline-none focus:border-zinc-700 font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {}
              <div className="flex-1 p-4 flex flex-col min-h-0 min-w-0 bg-[#0a0a0f]">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-3 gap-2">
                  <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    <span className="text-xs font-semibold text-zinc-400 flex-shrink-0">
                      Response Console
                    </span>
                    {response !== null && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                typeof response === 'string'
                                  ? response
                                  : JSON.stringify(response, null, 2)
                              );
                              setIsCopied(true);
                              setTimeout(() => setIsCopied(false), 2000);
                            } catch (err) {
                              console.error('Failed to copy:', err);
                            }
                          }}
                          className="text-[10px] px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition flex items-center gap-1 whitespace-nowrap"
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3 text-green-400" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                        <button
                          onClick={handleCopyCurl}
                          className="text-[10px] px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition flex items-center gap-1 whitespace-nowrap"
                        >
                          {isCurlCopied ? (
                            <>
                              <Check className="h-3 w-3 text-green-400" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Terminal className="h-3 w-3" />
                              <span className="hidden xs:inline">Copy as cURL</span>
                              <span className="xs:hidden">cURL</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={handleSaveCurl}
                          className="text-[10px] px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition flex items-center gap-1 whitespace-nowrap"
                        >
                          {isCurlSaved ? (
                            <>
                              <Check className="h-3 w-3 text-green-400" />
                              Saved!
                            </>
                          ) : (
                            <>
                              <Terminal className="h-3 w-3" />
                              <span className="hidden xs:inline">Save as cURL</span>
                              <span className="xs:hidden">Save</span>
                            </>
                          )}
                        </button>

                        {user && (
                          <button
                            onClick={() => {
                              if (collections.length > 0) {
                                setSaveCollectionId(collections[0].id);
                              }
                              setSaveRequestName(`cURL Request ${Date.now()}`);
                              setShowSaveRequestModal(true);
                            }}
                            className="text-[10px] px-2 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition flex items-center gap-1 whitespace-nowrap"
                          >
                            <Folder className="h-3 w-3" />
                            <span className="hidden xs:inline">Save to Collection</span>
                            <span className="xs:hidden">Collection</span>
                          </button>
                        )}
                        <button
                          onClick={() => setWordWrap(prev => !prev)}
                          title={wordWrap ? 'Disable word wrap' : 'Enable word wrap'}
                          aria-pressed={wordWrap}
                          className={`text-[10px] px-2 py-1 rounded transition flex items-center gap-1 whitespace-nowrap ${
                            wordWrap
                              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-600/30'
                              : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white border border-transparent'
                          }`}
                        >
                          <WrapText className="h-3 w-3" />
                          Wrap
                        </button>
                      </div>
                    )}
                  </div>

                  {statusInfo && (
                    <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1 whitespace-nowrap
          ${statusInfo.code >= 200 && statusInfo.code < 300 ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'}
        `}
                      >
                        {statusInfo.code === 0
                          ? 'FAIL'
                          : `${statusInfo.code} ${getStatusText(statusInfo.code)}`}
                      </span>
                      <span className="text-[10px] bg-zinc-900 border border-zinc-800 text-zinc-300 px-2 py-0.5 rounded whitespace-nowrap">
                        {statusInfo.time} ms
                      </span>
                      <span className="text-[10px] bg-zinc-900 border border-zinc-800 text-zinc-300 px-2 py-0.5 rounded whitespace-nowrap">
                        {formatSize(statusInfo.size)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Tab Switcher */}
                {response !== null && (
                  <div className="flex gap-1 mb-2 border-b border-zinc-800">
                    <button
                      onClick={() => setResponseTab('body')}
                      className={`px-3 py-1.5 text-xs font-medium transition ${
                        responseTab === 'body'
                          ? 'text-indigo-400 border-b-2 border-indigo-500'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Body
                    </button>
                    <button
                      onClick={() => setResponseTab('headers')}
                      className={`px-3 py-1.5 text-xs font-medium transition ${
                        responseTab === 'headers'
                          ? 'text-indigo-400 border-b-2 border-indigo-500'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Headers{' '}
                      {Object.keys(responseHeaders).length > 0 && (
                        <span className="ml-1 text-[10px] bg-zinc-800 px-1.5 py-0.5 rounded">
                          {Object.keys(responseHeaders).length}
                        </span>
                      )}
                    </button>
                  </div>
                )}

                <div className="flex-1 bg-[#07070b] border border-zinc-800/80 rounded-xl overflow-hidden flex flex-col min-h-0">
                  {responseTab === 'body' ? (
                    response ? (
                      statusInfo && statusInfo.size > MAX_RENDER_SIZE ? (
                        <div className="flex-1 flex flex-col items-center justify-center gap-4 text-zinc-400">
                          <AlertCircle className="h-10 w-10 text-yellow-500" />

                          <p className="font-semibold">Response too large to display</p>

                          <p className="text-xs text-zinc-500">
                            Size: {formatSize(statusInfo.size)}
                          </p>

                          <button
                            onClick={handleDownloadResponse}
                            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 rounded text-white"
                          >
                            Download JSON
                          </button>
                        </div>
                      ) : (
                        <pre
                          className={`flex-1 p-3 sm:p-4 overflow-auto text-xs font-mono text-indigo-300 leading-relaxed select-text ${
                            wordWrap ? 'whitespace-pre-wrap break-all' : 'whitespace-pre'
                          }`}
                        >
                          {typeof response === 'string'
                            ? response
                            : JSON.stringify(response, null, 2)}
                        </pre>
                      )
                    ) : loading ? (
                      <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs p-4">
                        <span className="h-7 w-7 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mb-2"></span>
                        Retrieving target response...
                      </div>
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center text-zinc-500 text-xs text-center p-4 sm:p-6">
                        <Terminal className="h-8 w-8 text-zinc-700 mb-2" />
                        <p className="font-semibold text-zinc-400">Response is empty</p>
                        <p className="text-[10px] text-zinc-600 mt-1 max-w-[240px]">
                          Enter a URL and click Send above to run an API request through the Kyreqo
                          engine.
                        </p>
                      </div>
                    )
                  ) : (
                    <div className="flex-1 p-3 sm:p-4 overflow-auto">
                      {Object.keys(responseHeaders).length > 0 ? (
                        <>
                          {/* Copy All button */}
                          <div className="flex justify-end mb-2">
                            <button
                              type="button"
                              onClick={handleCopyAllResponseHeaders}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white rounded transition text-[11px]"
                              title="Copy all response headers"
                            >
                              {areAllHeadersCopied ? (
                                <>
                                  <Check className="h-3 w-3 text-green-400" />
                                  Copied!
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy All
                                </>
                              )}
                            </button>
                          </div>

                          <table className="w-full text-xs">
                            <thead>
                              <tr className="border-b border-zinc-800">
                                <th className="text-left py-2 text-zinc-400 font-medium">Header</th>
                                <th className="text-left py-2 text-zinc-400 font-medium">Value</th>
                              </tr>
                            </thead>

                            <tbody>
                              {Object.entries(responseHeaders).map(([key, value]) => (
                                <tr
                                  key={key}
                                  className="border-b border-zinc-800/50 hover:bg-zinc-800/30 transition"
                                >
                                  <td className="py-1.5 text-zinc-300 font-mono text-[11px] pr-4">
                                    {key}
                                  </td>

                                  <td className="py-1.5 text-zinc-300 font-mono text-[11px]">
                                    <div className="flex items-start gap-2">
                                      <span className="flex-1 break-all">{value}</span>

                                      <button
                                        type="button"
                                        onClick={() => handleCopyResponseHeader(key, value)}
                                        className="flex-shrink-0 p-1 text-zinc-500 hover:text-indigo-400 transition"
                                        title={`Copy ${key} value`}
                                        aria-label={`Copy ${key} value`}
                                      >
                                        {copiedHeaderKey === key ? (
                                          <Check className="h-3.5 w-3.5 text-green-400" />
                                        ) : (
                                          <Copy className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </>
                      ) : (
                        <div className="flex items-center justify-center h-full text-zinc-500 text-xs">
                          No headers received
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {}
      {showResetConfirmModal && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[60] p-4"
          onClick={() => setShowResetConfirmModal(false)}
        >
          <div
            className="w-full max-w-sm bg-[#0c0c10] border border-[#1f1f29] rounded-xl p-6 shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-lg bg-rose-500/10 border border-rose-500/20 flex items-center justify-center flex-shrink-0">
                <AlertCircle className="h-5 w-5 text-rose-400" />
              </div>

              <div>
                <h3 className="text-sm font-semibold text-white">Reset request?</h3>

                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                  This will clear your current URL, headers, parameters, and request body. This
                  action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                type="button"
                onClick={() => setShowResetConfirmModal(false)}
                className="px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-lg transition"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={confirmResetRequest}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg transition"
              >
                Reset Request
              </button>
            </div>
          </div>
        </div>
      )}
      <KeyboardShortcutsModal
        isOpen={showKeyboardShortcuts}
        onClose={() => setShowKeyboardShortcuts(false)}
      />
      <ImportCurlModal
        isOpen={showImportCurlModal}
        onClose={() => setShowImportCurlModal(false)}
        onImport={handleImportCurl}
      />
      {showSaveRequestModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-6 w-full max-w-sm">
            <h3 className="text-lg font-medium text-white mb-4">Save Active Request</h3>

            <div className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Request Name *</label>
                <input
                  type="text"
                  value={saveRequestName}
                  onChange={e => setSaveRequestName(e.target.value)}
                  placeholder="e.g. Fetch Users List"
                  className="w-full px-3 py-2 bg-zinc-950 text-white rounded border border-zinc-800 focus:outline-none focus:border-zinc-700 transition"
                  onKeyPress={e => e.key === 'Enter' && handleSaveRequest()}
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1">Collection Folder *</label>
                <select
                  value={saveCollectionId}
                  onChange={e => setSaveCollectionId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full px-3 py-2 bg-zinc-950 text-white rounded border border-zinc-800 focus:outline-none focus:border-zinc-700 transition"
                >
                  <option value="" disabled>
                    Select a folder
                  </option>
                  {collections.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 mt-6">
              <button
                className="px-4 py-2 text-xs font-semibold text-zinc-400 hover:text-white transition"
                onClick={() => {
                  setShowSaveRequestModal(false);
                  setSaveRequestName('');
                  setSaveCollectionId('');
                }}
              >
                Cancel
              </button>
              <button
                className="px-4 py-2 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white rounded transition disabled:opacity-50"
                onClick={handleSaveRequest}
                disabled={!saveRequestName.trim() || !saveCollectionId}
              >
                Save Request
              </button>
            </div>
          </div>
        </div>
      )}
      <OnboardingWizard />
      <BenchmarkModal
        isOpen={showBenchmarkModal}
        onClose={() => setShowBenchmarkModal(false)}
        url={url}
        method={method}
        headers={headers}
        body={body}
        currentWorkspaceId={currentWorkspaceId}
      />
    </div>
  );
}
