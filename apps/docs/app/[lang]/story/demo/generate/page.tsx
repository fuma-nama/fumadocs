import type { Document } from 'fumadocs-openapi';
import { Frame } from '../../../(landing)/sections/generate/frame';
import { field, path } from '../../../(landing)/sections/generate/demo';
import spec from '../../../(landing)/sections/generate/openapi.json';

const before = structuredClone(spec);
const { get } = before.paths[path];
Reflect.deleteProperty(
  before.components.schemas.Planet.properties.physicalProperties.properties,
  field,
);
Reflect.deleteProperty(
  get.responses['200'].content['application/json'].example.physicalProperties,
  field,
);

/** Generate's screen on the landing */
export default function Page() {
  return <Frame before={before as Document} after={spec as Document} />;
}
