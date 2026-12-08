add_library(hv_hash_set examples/basic.cpp examples/calls.cpp)
# Includes are repository-relative, such as "content/ds/hash-set/impl.hpp".
target_include_directories(hv_hash_set PUBLIC "${PROJECT_SOURCE_DIR}")
target_link_libraries(hv_hash_set PUBLIC hv::trace hv::calls)

if(BUILD_TESTING AND NOT EMSCRIPTEN)
    add_executable(hv_hash_set_tests tests/hash_set_test.cpp)
    target_link_libraries(hv_hash_set_tests PRIVATE hv_hash_set Catch2::Catch2WithMain)
    # The snapshot test finds its file through a repository-relative source path.
    catch_discover_tests(hv_hash_set_tests WORKING_DIRECTORY "${PROJECT_SOURCE_DIR}")
endif()
