package com.rafaelmatsuyama.corebanking.repository;

import com.rafaelmatsuyama.corebanking.entity.Transaction;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    // Unindexed query on transactions table -> triggers PostgreSQL Sequential Scan
    List<Transaction> findByAccountIdOrderByTransactionDateDesc(Long accountId, Pageable pageable);
}
