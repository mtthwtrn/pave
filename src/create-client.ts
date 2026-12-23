import { cacheExecute } from './cache-execute.ts';
import type {
  InferQueryResult,
  Query,
  SchemaTypes,
  ValidateQuery
} from './index.ts';
import { injectType } from './inject-type.ts';
import { mergeCaches } from './merge-caches.ts';
import { mergeRefs } from './merge-refs.ts';
import { normalize } from './normalize.ts';
import type { UntypedQuery } from './query.ts';
import type { IsUntypedQuery } from './type-utils.ts';

const { Set } = globalThis;

const defaultTransform = ({ query }: { query: Query }) => injectType(query);

const noopTransform = ({ query }: { query: Query }) => query;

export type Watcher = {
  data?: any;
  onChange: (data: any) => void;
  query?: Query;
};

export type Client<
  Execute extends (options: { query: Query; [K: string]: any }) => Promise<any>
> = {
  cache: { [K: string]: any };
  cacheExecute: (options: { key?: string; query: Query }) => any;
  cacheUpdate: (options: { data: any }) => Client<Execute>;
  execute: (options: Parameters<Execute>[0]) => Promise<any>;
  update: (options: { data: any; query: Query }) => Client<Execute>;
  watch: (
    options: Watcher
  ) =>
    | { unwatch: () => boolean; data?: undefined }
    | { data: any; unwatch: () => boolean };
};

type CheckedQuery<
  Types extends SchemaTypes,
  Root extends keyof Types & string,
  Q
> = Q &
  NoInfer<IsUntypedQuery<Q> extends true ? Q : ValidateQuery<Types, Root, Q>>;

type ClientResult<
  Types extends SchemaTypes,
  Root extends keyof Types & string,
  Q,
  InjectType extends boolean
> =
  IsUntypedQuery<Q> extends true
    ? any
    : InferQueryResult<Types, Root, Q, InjectType>;

export type TypedClient<
  Types extends SchemaTypes,
  Root extends keyof Types & string,
  ExtraOptions extends { [K: string]: any } = {},
  InjectType extends boolean = true
> = {
  cache: { [K: string]: any };
  cacheExecute: {
    <const Q extends Query<Types, Root>>(options: {
      key?: undefined;
      query: CheckedQuery<Types, Root, Q>;
    }): ClientResult<Types, Root, Q, InjectType> | undefined;
    <const Q extends { [K: string]: any }>(options: {
      key?: undefined;
      query: CheckedQuery<Types, Root, Q>;
    }): ClientResult<Types, Root, Q, InjectType> | undefined;
    (options: { key?: string; query: UntypedQuery }): any;
  };
  cacheUpdate: (options: {
    data: any;
  }) => TypedClient<Types, Root, ExtraOptions, InjectType>;
  execute: {
    <const Q extends Query<Types, Root>>(
      options: Omit<ExtraOptions, 'query'> & {
        query: CheckedQuery<Types, Root, Q>;
      }
    ): Promise<ClientResult<Types, Root, Q, InjectType>>;
    <const Q extends { [K: string]: any }>(
      options: Omit<ExtraOptions, 'query'> & {
        query: CheckedQuery<Types, Root, Q>;
      }
    ): Promise<ClientResult<Types, Root, Q, InjectType>>;
  };
  update: {
    <const Q extends Query<Types, Root>>(options: {
      data: ClientResult<Types, Root, Q, InjectType>;
      query: CheckedQuery<Types, Root, Q>;
    }): TypedClient<Types, Root, ExtraOptions, InjectType>;
    <const Q extends { [K: string]: any }>(options: {
      data: ClientResult<Types, Root, Q, InjectType>;
      query: CheckedQuery<Types, Root, Q>;
    }): TypedClient<Types, Root, ExtraOptions, InjectType>;
  };
  watch: {
    (options: {
      data?: any;
      onChange: (data: { [K: string]: any }) => void;
      query?: undefined;
    }): { data?: undefined; unwatch: () => boolean };
    <const Q extends Query<Types, Root>>(options: {
      data?: ClientResult<Types, Root, Q, InjectType>;
      onChange: (data: ClientResult<Types, Root, Q, InjectType>) => void;
      query: CheckedQuery<Types, Root, Q>;
    }): {
      data: ClientResult<Types, Root, Q, InjectType> | undefined;
      unwatch: () => boolean;
    };
    <const Q extends { [K: string]: any }>(options: {
      data?: ClientResult<Types, Root, Q, InjectType>;
      onChange: (data: ClientResult<Types, Root, Q, InjectType>) => void;
      query: CheckedQuery<Types, Root, Q>;
    }): {
      data: ClientResult<Types, Root, Q, InjectType> | undefined;
      unwatch: () => boolean;
    };
  };
};

type CreateClientOptions<ExecuteFn> = {
  cache?: { [K: string]: any };
  execute: ExecuteFn;
  getKey?: (value: { [K: string]: any }) => string | null;
  transformQuery?: ((options: { key?: string; query: Query }) => Query) | null;
};

type CreateClient = {
  <
    Execute extends (options: {
      query: Query;
      [K: string]: any;
    }) => Promise<any>
  >(
    options: CreateClientOptions<Execute>
  ): Client<Execute>;
  <
    Types extends SchemaTypes,
    Root extends keyof Types & string,
    ExtraOptions extends { [K: string]: any } = {}
  >(
    options: Omit<
      CreateClientOptions<
        (
          options: Omit<ExtraOptions, 'query'> & { query: Query }
        ) => Promise<any>
      >,
      'transformQuery'
    > & { transformQuery: null }
  ): TypedClient<Types, Root, ExtraOptions, false>;
  <
    Types extends SchemaTypes,
    Root extends keyof Types & string,
    ExtraOptions extends { [K: string]: any } = {},
    InjectType extends boolean = true
  >(
    options: CreateClientOptions<
      (options: Omit<ExtraOptions, 'query'> & { query: Query }) => Promise<any>
    >
  ): TypedClient<Types, Root, ExtraOptions, InjectType>;
};

export const createClient: CreateClient = <
  Execute extends (options: { query: Query; [K: string]: any }) => Promise<any>
>({
  cache,
  execute,
  getKey,
  transformQuery
}: {
  cache?: { [K: string]: any };
  execute: Execute;
  getKey?: (value: { [K: string]: any }) => string | null;
  transformQuery?: ((options: { key?: string; query: Query }) => Query) | null;
}): any => {
  const transform =
    transformQuery === undefined
      ? defaultTransform
      : transformQuery === null
        ? noopTransform
        : transformQuery;
  const watchers = new Set<Watcher>();
  let currentUpdate: { [K in keyof any]: never } | undefined;

  const client: Client<Execute> = {
    cache: cache ?? {},

    cacheExecute: ({ key, query }) =>
      cacheExecute({
        cache: client.cache,
        key,
        query: transform({ key, query })
      }),

    cacheUpdate: ({ data }) => {
      const prev = client.cache;
      client.cache = mergeCaches(prev, data);
      if (client.cache === prev) return client;

      const thisUpdate = (currentUpdate = {});

      watchers.forEach(watcher => {
        if (thisUpdate !== currentUpdate) return;

        const { data, onChange, query } = watcher;
        if (!query) return onChange(client.cache);

        const newData = mergeRefs(client.cacheExecute({ query }), data);
        if (newData !== data) onChange((watcher.data = newData));
      });

      return client;
    },

    execute: async ({ query, ...rest }) => {
      query = transform({ query });
      const data = await execute({ query, ...rest });
      client.update({ data, query });
      return data;
    },

    update: ({ data, query }) => {
      query = transform({ query });
      data = normalize({ data, getKey, query });
      return client.cacheUpdate({ data });
    },

    watch: ({ data, onChange, query }) => {
      const watcher: Watcher = { onChange };
      watchers.add(watcher);
      const unwatch = () => watchers.delete(watcher);
      if (!query) return { unwatch };

      watcher.query = query = transform({ query });
      watcher.data = data = mergeRefs(client.cacheExecute({ query }), data);
      return { data, unwatch };
    }
  };

  return client;
};
