const REF_COLLECTIONS = ["components", "requirements", "questions", "risks", "decisions"];

/** All spec references in a feature, as [key, ref, ownerId]. Key is `${ownerId}#${index}`. */
function* walkRefs(feature) {
  for (const coll of REF_COLLECTIONS) {
    for (const item of feature[coll] ?? []) {
      for (let i = 0; i < (item.refs ?? []).length; i++) yield [`${item.id}#${i}`, item.refs[i], item.id];
    }
  }
  for (const fl of feature.flows ?? []) {
    for (const st of fl.steps ?? []) {
      for (let i = 0; i < (st.refs ?? []).length; i++) yield [`${fl.id}.${st.id}#${i}`, st.refs[i], `${fl.id}.${st.id}`];
    }
  }
}

module.exports = { walkRefs };
