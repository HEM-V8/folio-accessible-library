export function pipe(...stages) {
  const steps = stages.flat().filter((stage) => typeof stage === 'function')
  return (input, ...args) =>
    steps.reduce((value, stage) => stage(value, ...args), input)
}

export function composePredicates(...predicates) {
  const checks = predicates.flat().filter((predicate) => typeof predicate === 'function')
  return (item, ...args) => checks.every((predicate) => predicate(item, ...args))
}

export function createTierPartitioner(itemsPerTier = 5) {
  const tierSize = Math.max(1, Math.floor(Number(itemsPerTier) || 1))

  function partition(items = []) {
    const list = Array.isArray(items) ? items : []
    const tiers = []
    for (let index = 0; index < list.length; index += tierSize) {
      tiers.push(list.slice(index, index + tierSize))
    }
    return tiers
  }

  function visible(items = [], expanded = true) {
    const tiers = partition(items)
    return {
      tiers,
      visibleTiers: expanded ? tiers : tiers.slice(0, 1),
    }
  }

  partition.tierSize = tierSize
  partition.partition = partition
  partition.chunk = partition
  partition.visible = visible
  return partition
}
