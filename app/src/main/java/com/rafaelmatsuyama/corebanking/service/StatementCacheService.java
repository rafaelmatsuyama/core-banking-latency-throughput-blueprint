package com.rafaelmatsuyama.corebanking.service;

import com.rafaelmatsuyama.corebanking.entity.Transaction;
import com.rafaelmatsuyama.corebanking.repository.TransactionRepository;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.List;

@Service
public class StatementCacheService {

    private static final Logger log = LoggerFactory.getLogger(StatementCacheService.class);

    private final TransactionRepository transactionRepository;
    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;

    @Value("${app.cache.enabled:false}")
    private boolean cacheEnabled;

    @Value("${app.cache.ttl-seconds:30}")
    private long ttlSeconds;

    public StatementCacheService(TransactionRepository transactionRepository,
                                 StringRedisTemplate redisTemplate,
                                 ObjectMapper objectMapper) {
        this.transactionRepository = transactionRepository;
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
    }

    /**
     * Retrieves the bank statement applying the Cache-Aside (Lazy Loading) pattern.
     *
     * 1. When cache is disabled (default): queries the relational database directly.
     * 2. When enabled:
     *    - Checks if the key exists in Redis (Cache Hit: sub-millisecond response).
     *    - If missing (Cache Miss): queries PostgreSQL, populates Redis with TTL, and returns.
     */
    public List<Transaction> getStatement(Long accountId) {
        if (!cacheEnabled) {
            return transactionRepository.findByAccountIdOrderByTransactionDateDesc(
                    accountId,
                    PageRequest.of(0, 50)
            );
        }

        String cacheKey = "statement:" + accountId;

        // 1. Attempt to read from Redis (Cache-Aside: Read Path)
        try {
            String cachedJson = redisTemplate.opsForValue().get(cacheKey);
            if (cachedJson != null && !cachedJson.isBlank()) {
                log.debug("Cache HIT for key {}", cacheKey);
                return objectMapper.readValue(cachedJson, new TypeReference<List<Transaction>>() {});
            }
        } catch (Exception e) {
            log.warn("Redis cache read failed for key {}. Falling back to database: {}", cacheKey, e.getMessage());
        }

        // 2. Cache MISS: Query relational database
        log.debug("Cache MISS for key {}. Querying PostgreSQL...", cacheKey);
        List<Transaction> statement = transactionRepository.findByAccountIdOrderByTransactionDateDesc(
                accountId,
                PageRequest.of(0, 50)
        );

        // 3. Populate Redis cache with deterministic TTL
        try {
            String json = objectMapper.writeValueAsString(statement);
            redisTemplate.opsForValue().set(cacheKey, json, Duration.ofSeconds(ttlSeconds));
            log.debug("Key {} stored in Redis with {}s TTL", cacheKey, ttlSeconds);
        } catch (Exception e) {
            log.warn("Failed to write Redis cache for key {}: {}", cacheKey, e.getMessage());
        }

        return statement;
    }

    public boolean isCacheEnabled() {
        return cacheEnabled;
    }
}
