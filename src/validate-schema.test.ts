import { strict as assert } from 'node:assert';

import type { Schema } from './index.ts';
import { validateSchema } from './validate-schema.ts';

export default () => {
  assert.throws(
    () =>
      validateSchema({
        schema: { emptyOneOf: { oneOf: {}, resolveType: () => '' } }
      }),
    new Error('Expected "emptyOneOf"."oneOf" to define at least one type')
  );

  const wrapValidate = <S extends Schema<any>>({ schema }: { schema: S }): S =>
    validateSchema({ schema });
  const checkInvalidSchemaType = () => {
    // @ts-expect-error invalid schema entry must fail compile-time validation
    validateSchema({ schema: { bad: 123 } });
  };
  assert.equal(typeof wrapValidate, 'function');
  assert.equal(typeof checkInvalidSchemaType, 'function');
};
