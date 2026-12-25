//! sd-tokenizer: replaces a hash map per node, which took about 130 MB for UMT5, with flat arrays.

pub struct TrieBuilder<Label> {
    /// Every element, end to end. `ends[i]` is where element `i` stops.
    labels: Vec<Label>,
    ends: Vec<usize>,
}

impl<Label> Default for TrieBuilder<Label> {
    fn default() -> Self {
        Self {
            labels: vec![],
            ends: vec![],
        }
    }
}

impl<Label: Ord + Copy> TrieBuilder<Label> {
    pub fn push(&mut self, element: &[Label]) {
        self.labels.extend_from_slice(element);
        self.ends.push(self.labels.len());
    }

    pub fn build(self) -> Trie<Label> {
        let element = |i: u32| {
            let i = i as usize;
            let start = if i == 0 { 0 } else { self.ends[i - 1] };
            &self.labels[start..self.ends[i]]
        };
        let mut sorted: Vec<u32> = (0..self.ends.len() as u32).collect();
        sorted.sort_unstable_by(|a, b| element(*a).cmp(element(*b)));

        // Breadth first, so the children of a node sit next to each other. Each node is the range
        // of sorted elements that start with its prefix.
        let mut trie = Trie {
            labels: vec![],
            is_leaf: vec![],
            children: vec![],
        };
        let mut level = vec![(0, sorted.len())];
        let mut depth = 0;
        let mut nodes = 1;
        while !level.is_empty() {
            let mut next = vec![];
            for (mut from, to) in level {
                // The prefix itself sorts before everything that continues it.
                let start = from;
                while from < to && element(sorted[from]).len() == depth {
                    from += 1;
                }
                trie.is_leaf.push(from > start);
                trie.children.push(nodes);
                while from < to {
                    let label = element(sorted[from])[depth];
                    let same = sorted[from..to].partition_point(|i| element(*i)[depth] == label);
                    trie.labels.push(label);
                    next.push((from, from + same));
                    nodes += 1;
                    from += same;
                }
            }
            level = next;
            depth += 1;
        }
        trie.children.push(nodes);
        trie.labels.shrink_to_fit();
        trie.is_leaf.shrink_to_fit();
        trie.children.shrink_to_fit();
        trie
    }
}

/// Node 0 is the root. The children of node `n` are nodes `children[n]..children[n + 1]`, in label
/// order. The root has no label, so node `n`'s label is `labels[n - 1]`.
#[derive(Clone)]
pub struct Trie<Label> {
    labels: Vec<Label>,
    is_leaf: Vec<bool>,
    children: Vec<u32>,
}

impl<Label: Ord + Copy> Trie<Label> {
    fn child(&self, node: usize, label: Label) -> Option<usize> {
        let first = self.children[node] as usize;
        let end = self.children[node + 1] as usize;
        let found = self.labels[first - 1..end - 1].binary_search(&label).ok()?;
        Some(first + found)
    }

    pub fn common_prefix_search<T>(&self, iterator: T) -> TrieIterator<'_, Label, T>
    where
        T: Iterator<Item = Label>,
    {
        TrieIterator {
            trie: self,
            node: 0,
            prefix: vec![],
            iterator,
        }
    }
}

pub struct TrieIterator<'a, Label, T> {
    trie: &'a Trie<Label>,
    node: usize,
    prefix: Vec<Label>,
    iterator: T,
}

impl<Label, T> Iterator for TrieIterator<'_, Label, T>
where
    Label: Ord + Copy,
    T: Iterator<Item = Label>,
{
    type Item = Vec<Label>;
    fn next(&mut self) -> Option<Self::Item> {
        loop {
            let label = self.iterator.next()?;
            self.prefix.push(label);
            self.node = self.trie.child(self.node, label)?;
            if self.trie.is_leaf[self.node] {
                return Some(self.prefix.clone());
            }
        }
    }
}
