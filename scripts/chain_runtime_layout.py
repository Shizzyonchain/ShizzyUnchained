"""Validate event layouts by meaning, not portable type IDs or runtime number."""
import hashlib
import json

def review_start(archive, indexed=False):
    full=archive['eventReview']['toBlock']
    latest=max(full,archive.get('indexedReview',{}).get('toBlock',full)) if indexed else full
    return latest+1

def normalized_type(types, ident, stack=()):
    if ident in stack:
        raise ValueError('Recursive target type requires review')
    definition = types[ident]['type']['def']
    if 'primitive' in definition:
        return definition['primitive']
    if 'sequence' in definition:
        return ['vec', normalized_type(types, definition['sequence']['type'], stack+(ident,))]
    if 'tuple' in definition:
        return ['tuple', *[normalized_type(types, t, stack+(ident,)) for t in definition['tuple']]]
    if 'array' in definition:
        d=definition['array']; return ['array',d['len'],normalized_type(types,d['type'],stack+(ident,))]
    if 'composite' in definition:
        return ['struct', *[[f['name'],normalized_type(types,f['type'],stack+(ident,))] for f in definition['composite']['fields']]]
    if 'variant' in definition:
        return ['enum', *[[v['name'],v['index'],[[f['name'],normalized_type(types,f['type'],stack+(ident,))] for f in v['fields']]] for v in definition['variant']['variants']]]
    raise ValueError('Unsupported target type requires review')

def layout(metadata, targets):
    types={t['id']:t for t in metadata['types']['types']}
    definitions=[]; event_type=None
    for p in metadata['pallets']:
        if p['name']=='System':
            event_type=next(s['type']['Plain'] for s in p['storage']['entries'] if s['name']=='Events')
        if not p.get('event'): continue
        for e in types[p['event']['ty']]['type']['def']['variant']['variants']:
            if (p['name'],e['name']) in targets:
                definitions.append({'pallet':p['name'],'palletIndex':p['index'],'event':e,
                    'shape':[[f['name'],normalized_type(types,f['type'])] for f in e['fields']]})
    if {(d['pallet'],d['event']['name']) for d in definitions} != targets or event_type is None:
        raise ValueError('Required event definitions missing')
    return definitions,event_type

def signature(definitions):
    return sorted([[d['pallet'],d['event']['name'],d['shape']] for d in definitions])

def validate_layout(definitions, approved):
    if signature(definitions) not in approved['layouts']:
        raise ValueError('Target event schema changed: inspect evidence before extending coverage')

def digest(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':')).encode()).hexdigest()
