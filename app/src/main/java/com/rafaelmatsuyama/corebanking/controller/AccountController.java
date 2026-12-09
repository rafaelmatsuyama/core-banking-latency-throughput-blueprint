package com.rafaelmatsuyama.corebanking.controller;

import com.rafaelmatsuyama.corebanking.dto.TransferDTO;
import com.rafaelmatsuyama.corebanking.entity.Transaction;
import com.rafaelmatsuyama.corebanking.repository.AccountRepository;
import com.rafaelmatsuyama.corebanking.repository.TransactionRepository;
import com.rafaelmatsuyama.corebanking.service.StatementCacheService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class AccountController {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final StatementCacheService statementCacheService;

    public AccountController(AccountRepository accountRepository,
                             TransactionRepository transactionRepository,
                             StatementCacheService statementCacheService) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.statementCacheService = statementCacheService;
    }

    /**
     * Lightweight Route: Balance Lookup by PK
     * Uses the primary index of the accounts table (response time < 5ms).
     */
    @GetMapping("/accounts/{id}/balance")
    public ResponseEntity<?> getBalance(@PathVariable Long id) {
        return accountRepository.findById(id)
                .map(account -> ResponseEntity.ok(Map.of(
                        "account", account.getId(),
                        "holder", account.getHolderName(),
                        "balance", account.getBalance()
                )))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND)
                        .body(Map.of("error", "Account not found")));
    }

    /**
     * Bank Statement Route:
     * - Without PostgreSQL index: Massive Sequential Scan (P99 > 600ms - Lab 01B/02B).
     * - With composite PostgreSQL index: Direct Index Scan (P99 ~ 35ms - Lab 03A).
     * - With Redis Cache-Aside: Sub-millisecond in-memory response (P99 ~ 2ms - Lab 03B).
     */
    @GetMapping("/accounts/{id}/statement")
    public ResponseEntity<List<Transaction>> getStatement(@PathVariable Long id) {
        List<Transaction> statement = statementCacheService.getStatement(id);
        return ResponseEntity.ok(statement);
    }

    /**
     * Transfer Route: Simple Write Operation
     * Persists financial movement in the transactions table.
     */
    @PostMapping("/transfers")
    public ResponseEntity<?> executeTransfer(@RequestBody TransferDTO dto) {
        if (dto.getSourceAccount() == null || dto.getAmount() == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Incomplete transfer payload"));
        }

        Transaction transaction = new Transaction(
                dto.getSourceAccount(),
                "INSTANT_TRANSFER",
                dto.getAmount(),
                "Transfer to account " + dto.getDestinationAccount(),
                LocalDateTime.now()
        );
        transactionRepository.save(transaction);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "status", "CONFIRMED",
                "transactionId", transaction.getId(),
                "amount", dto.getAmount()
        ));
    }
}
